import jwt from 'jsonwebtoken';
import cookieParser from 'cookie-parser';
import express from 'express';
import { engine } from 'express-handlebars';
import bcrypt from 'bcryptjs';

const CLAVE_SECRETA = 'CLAVESECRETAPAGINAWEB';
const AUTH_COOKIE_NAME = 'cookiesegura';

//base de datos
import { neon } from '@neondatabase/serverless';

const sql = neon(
  'postgresql://Test_owner:5iTduFEvQ0yf@ep-proud-bush-a55fjhwd.us-east-2.aws.neon.tech/Test?sslmode=require'
);

//listo base de datos

const app = express();

app.use(cookieParser());

app.engine('handlebars', engine());
app.set('view engine', 'handlebars');
app.set('views', './views');

app.use(express.json());
app.use(express.urlencoded({ extended: false }));

const users = [];

app.post('/user', (req, res) => {
  const name = req.body.name;
  const apellido = req.body.apellido;
  const newUser = {
    name: name,
    apellido: apellido,
  };

  users.push(newUser);
  res.redirect('/login');
});

app.use('/files', express.static('public'));

const authMiddleware = async (req, res, next) => {
  const token = req.cookies[AUTH_COOKIE_NAME];

  try {
    req.user = jwt.verify(token, CLAVE_SECRETA);
    const results = await sql('SELECT * FROM users WHERE id = $1', [
      req.user.id,
    ]);
    req.user = results[0];
    req.user.salutation = `Hola ${req.user.name}`;
    next();
  } catch (e) {
    res.render('unauthorized', { styles: styles.admin });
  }
};

const isAdminMiddleware = async (req, res, next) => {
  if (!req.user.admin) {
    res.render('noadmin', { styles: styles.admin });
    return;
  }
  next();
};

//css

const styles = {
  home: [{ url: '/files/css/style.css' }],
  login: [{ url: '/files/css/loginstyle.css' }],
  carrito: [{ url: '/files/css/carritostyle.css' }],
  admin: [{ url: '/files/css/adminstyle.css' }],
  historial: [{ url: '/files/css/historial.css' }],
};

//vistas inicio
app.get('/error', (req, res) => {
  res.render('error', { styles: styles.home });
});

app.get('/admin', authMiddleware, isAdminMiddleware, async (req, res) => {
  const products = await sql('SELECT * FROM producto');
  const message = req.query.successMessage;

  const error = req.query.errorMessage;
  res.render('admin', {
    styles: styles.admin,
    products,
    message,
    error,
  });
});

app.get('/unauthorized', async (req, res) => {
  res.render('unauthorized', { styles: styles.admin });
});

app.get('/profile', authMiddleware, async (req, res) => {
  const userId = req.user.id;
  const query = 'SELECT name,email,money FROM users WHERE id= $1';
  const results = await sql(query, [userId]);
  // [ {name,email,money}]
  
  const { name, email, money } = results[0]; // Obtiene las propiedades directamente
  res.render('profile', { styles: styles.admin, name, email, money });
});

app.get('/login', (req, res) => {
  const error = req.query.error;
  res.render('login', { error, styles: styles.login });
});

app.get('/historial', authMiddleware, async (req, res) => {
  const id = req.user.id;
  const query = 'SELECT * FROM recibos';
  const results = await sql(query);

  const queryTotal = 'SELECT SUM(total) AS total_sum FROM recibos;';
  const totalResult = await sql(queryTotal);

  // Si totalResult es un array, accedemos a la primera posición
  const total = totalResult[0]?.total_sum || 0; // En caso de que esté vacío, se asigna 0

  res.render('historial', { styles: styles.historial, results, total});
});

app.get('/carrito', authMiddleware, async (req, res) => {
  const message = req.query.message;
  const error = req.query.error;
  const userId = req.user.id;
  const money = req.user.money;

  const queryproductos =
    'SELECT p.id, p.name, p.price, p.url, sc.quantity FROM producto p JOIN shoppingcart sc ON p.id = sc.product_id WHERE sc.user_id = $1;';

  const results = await sql(queryproductos, [userId]);
  let total = 0;
  results.forEach((item) => {
    total += item.price * item.quantity;
  });
  //const total =

  const productosCarrito = results;

  if (productosCarrito.length === 0) {
    res.render('carrito', {
      productosCarrito,
      styles: styles.carrito,
      money,
      total,
      error,
      message,
      vacio: true,
    });
    return;
  }
  res.render('carrito', {
    productosCarrito,
    styles: styles.carrito,
    money,
    total,
    error,
    message,
    vacio: false,
  });
});

app.get('/', authMiddleware, async (req, res) => {
  const userId = req.user.id;
  try {
    const productos = await sql('SELECT * FROM producto');
    res.render('home', {
      productos,
      styles: styles.home,
      userId,
    });
  } catch (err) {
    console.error(err);
    res.status(500).send('Error en la base de datos');
  }
});

app.get('/tests', async (req, res) => {
  const lista = await sql('SELECT * FROM users');
  const products = await sql('SELECT * FROM producto');
  res.render('tests', { lista, products });
});

app.get('/registro', (req, res) => {
  res.render('registro', { styles: styles.login });
});

app.get('/error', (req, res) => {
  res.render('error', { styles: styles.admin });
});

app.get('/editarProducto', async (req, res) => {
  const id = req.query.id;
  const query = 'SELECT name,price,url,category FROM producto WHERE id = $1';
  const results = await sql(query, [id]);
  console.log('resultados');
  console.log(results);

  if (results.length === 0) {
    res.redirect('admin');
    return;
  }
  const { name, price, url, category } = results[0];

  res.render('editarproducto', {
    id,
    name,
    price,
    url,
    category,
    styles: styles.admin,
  });
});

app.get('/crearProducto', async (req, res) => {
  res.render('crearproducto', { styles: styles.admin });
});

app.get('/actuadores', authMiddleware, async (req, res) => {
  const userId = req.user.id;
  try {
    const actuadores = await sql(
      "SELECT * FROM producto WHERE category = 'actuador'"
    );
    res.render('actuadores', {
      actuadores,
      styles: styles.home,
      userId,
    });
  } catch (err) {
    console.error(err);
    res.status(500).send('Error en la base de datos');
  }
});

app.get('/arduino', authMiddleware, async (req, res) => {
  const userId = req.user.id;
  try {
    const arduino = await sql(
      "SELECT * FROM producto WHERE category = 'arduino'"
    );
    res.render('arduino', {
      arduino,
      styles: styles.home,
      userId,
    });
  } catch (err) {
    console.error(err);
    res.status(500).send('Error en la base de datos');
  }
});

app.get('/computadores', authMiddleware, async (req, res) => {
  const userId = req.user.id;
  try {
    const computadores = await sql(
      "SELECT * FROM producto WHERE category = 'computador'"
    );
    res.render('computadores', {
      computadores,
      styles: styles.home,
      userId,
    });
  } catch (err) {
    console.error(err);
    res.status(500).send('Error en la base de datos');
  }
});

app.get('/sensores', authMiddleware, async (req, res) => {
  const userId = req.user.id;
  try {
    const sensores = await sql(
      "SELECT * FROM producto WHERE category = 'sensor'"
    );
    res.render('sensores', {
      sensores,
      styles: styles.home,
      userId,
    });
  } catch (err) {
    console.error(err);
    res.status(500).send('Error en la base de datos');
  }
});

//vistas fin

//post inicio

//carrito nuevo////////////////////////////////////////////////////////////////////////
app.post('/addToCart', authMiddleware, async (req, res) => {
  const productId = req.body.addToCart;
  const userId = req.body.addUser;
  const quantity = req.body.quantity;
  const query =
    'INSERT INTO shoppingcart (user_id, product_id, quantity) VALUES ($1, $2, $3)';
  try {
    await sql(query, [userId, productId, quantity]);
    console.log('id de usuario: ', userId);
    res.redirect(302, `/carrito?userId=${userId}`);
  } catch (error) {
    const select =
      'SELECT quantity FROM shoppingcart WHERE user_id = $1 AND product_id = $2';
    const results = await sql(select, [userId, productId]);
    const quantity = results[0].quantity + 1;
    const update =
      'UPDATE shoppingcart SET quantity=$1 WHERE user_id = $2 AND product_id = $3';
    await sql(update, [quantity, userId, productId]);
    res.redirect(302, `/carrito?userId=${userId}`);
  }
});

app.post('/remove-from-cart', authMiddleware, async (req, res) => {
  const userId = req.user.id;
  const id = req.body.productId;
  const query = 'DELETE FROM shoppingcart WHERE user_id=$1 AND product_id=$2';
  try {
    await sql(query, [userId, id]);
    res.redirect(302, `/carrito?userId=${userId}`); // Redirigir después de eliminar
  } catch (error) {
    res.redirect('/error');
  }
});

app.post('/updateQuantity', authMiddleware, async (req, res) => {
  const quantity = req.body.quantity;
  const productId = req.body.productId;
  const userId = req.user.id;

  const query =
    'UPDATE shoppingcart SET quantity=$1 WHERE user_id = $2 AND product_id = $3';
  await sql(query, [quantity, userId, productId]);
  res.redirect(302, '/carrito');
});


app.post('/purchase', authMiddleware, async (req, res) => {
  //obtener el valor total del carrito
  const money = req.user.money;
  const userId = req.user.id;
  const queryproductos =
    'SELECT p.id, p.name, p.price, p.url, sc.quantity FROM producto p JOIN shoppingcart sc ON p.id = sc.product_id WHERE sc.user_id = $1;';

  const results = await sql(queryproductos, [userId]);
  let total = 0;
  results.forEach((item) => {
    total += item.price * item.quantity;
  });
  //actualizar dinero en cuenta
  if (money < total) {
    res.redirect(
      '/carrito?message=No cuentas con dinero suficiente&error=error'
    );
    return;
  }

  const moneyLeft = money - total;

  //crear el recibo
  const queryCompra =
    'SELECT (product_id,quantity) FROM shoppingcart WHERE user_id = $1';
  const resultsCompra = await sql(queryCompra, [userId]);
  console.log('compra seleccionada : ', resultsCompra);
  const queryRecibo = 'INSERT INTO recibos(user_id, total) VALUES ($1,$2)';

  var error = false;
  for (const item of resultsCompra) {
    try {
      await sql(queryRecibo, [userId, total]);
    } catch (err) {
      console.log('error : ', err);
      error = true;
    }
  }

  //eliminar productos del carrito
  if (error === true) {
    res.redirect('/carrito?message=Error inesperado&error=error');
    return;
  }
  const queryDelete = 'DELETE FROM shoppingcart WHERE user_id = $1';
  await sql(queryDelete, [userId]);
  res.redirect('/carrito?message=Compra realizada con éxito&error=success');
  //actualizar finalmente el dinero
  const queryUser = 'UPDATE users SET money=$1 WHERE id = $2';
  await sql(queryUser, [moneyLeft, userId]);
});


//login
app.post('/login', async (req, res) => {
  // Obtener email y contraseña
  const email = req.body.email;
  const password = req.body.password;

  const query = 'SELECT id,password FROM users WHERE email = $1';
  const results = await sql(query, [email]);

  if (results.length === 0) {
    res.redirect(302, '/login?error=unauthorized');
    return;
  }

  const id = results[0].id;
  const hash = results[0].password;

  if (bcrypt.compareSync(password, hash)) {
    //+minutos
    const expiralacuki = Math.floor(Date.now() / 1000) + 30 * 60;
    const token = jwt.sign({ id }, CLAVE_SECRETA);
    res.cookie(AUTH_COOKIE_NAME, token, {
      httpOnly: true,
      secure: false,
      sameSite: "Lax",
      expires: new Date(Date.now() + 1000 * 60 * 60 * 24 * 7),
    });
    return res.redirect(302, '/profile');
  }

  res.redirect('/login?error=unauthorized');
});

//logout
app.post('/logout', (req, res) => {
  res.clearCookie(AUTH_COOKIE_NAME); // Borra la cookie de sesión
  res.redirect('/login'); // Redirige al usuario a la página de login
});

//registrar
app.post('/signup', async (req, res) => {
  const name = req.body.name;
  const email = req.body.email;
  const password = req.body.password;
  const money = 1000000000;
  const admin = true;

  const query =
    'INSERT INTO users (name, email, password, money,admin)VALUES ($1,$2,$3,$4,$5) RETURNING id';
  const hash = bcrypt.hashSync(password, 5);

  try {
    const results = await sql(query, [name, email, hash, money,admin]);

    const id = results[0].id;
    //+minutos
    const expiralacuki = Math.floor(Date.now() / 1000) + 30 * 60;

    const token = jwt.sign({ id, exp: expiralacuki }, CLAVE_SECRETA);

    res.cookie(AUTH_COOKIE_NAME, token, {
      httpOnly: true,
      secure: false,
      sameSite: "Lax",
      expires: new Date(Date.now() + 1000 * 60 * 60 * 24 * 7),
    });
    res.redirect('/profile');
  } catch {
    res.render('alreadyRegistered', { styles: styles.login });
  }
});

//crear poductos
app.post('/crearproducto', async (req, res) => {
  const { name, price, image, category } = req.body;

  if (!name || !price || !image || !category) {
    return res.render('crearproducto', {
      message: 'Todos los campos son requeridos',
      error: true,
      styles: styles.admin,
    });
  }

  const query =
    'INSERT INTO producto (name, price, url, category) VALUES ($1, $2, $3, $4)';

  try {
    await sql(query, [name, price, image, category]);
    res.render('crearproducto', {
      message: 'Producto añadido exitosamente',
      error: false,
      styles: styles.admin,
    });
  } catch (error) {
    console.error('Error al insertar el producto:', error);
    res.render('crearproducto', {
      message: 'Hubo un error al crear el producto',
      error: true,
      styles: styles.admin,
    });
  }
});

app.post('/editarproducto', async (req, res) => {
  const { id, name, price, image, category } = req.body;
  if (!name || !price || !image || !category) {
    return res.render('editarproducto', {
      message: 'Todos los campos son requeridos',
      error: true,
      styles: styles.admin,
      name,
      price,
      image,
      category,
    });
  }

  const query =
    'UPDATE producto SET name = $1, price = $2, url = $3, category = $4 WHERE id = $5;';

  try {
    await sql(query, [name, price, image, category, id]);
    res.redirect('/admin?successMessage=Producto actualizado exitosamente');
  } catch (error) {
    console.error('Error al actualizar el producto:', error);
    res.render('editarproducto', {
      message: 'Hubo un error al actualizar el producto',
      error: true,
      styles: styles.admin,
      name,
      price,
      image,
      category,
    });
  }
});

app.post('/borrarProducto', async (req, res) => {
  const id = req.body.id;
  console.log('si ocurre algo');
  console.log(id);

  try {
    await sql('DELETE FROM producto WHERE id = $1', [id]);
    res.redirect('/admin?successMessage=Producto eliminado exitosamente');
    console.log('exito');
  } catch {
    res.redirect('/admin?errorMessage=Problemas al intentar eliminar producto');
    console.log('fracaso');
  }
});
//post fin

app.listen(3000, () => console.log('listo'));
