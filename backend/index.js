const express = require('express');
const { Pool } = require('pg');
const cors = require('cors');
const path = require('path');

const app = express();
app.use(cors());
app.use(express.json());


const pool1 = new Pool({
  host: '127.0.0.1', port: 5433,
  user: 'postgres', password: 'postgres', database: 'empresa',
  connectionTimeoutMillis: 2000,
  idleTimeoutMillis: 10000,
  max: 5
});

const pool2 = new Pool({
  host: '127.0.0.1', port: 5434,
  user: 'postgres', password: 'postgres', database: 'empresa',
  connectionTimeoutMillis: 2000,
  idleTimeoutMillis: 10000,
  max: 5
});

pool1.on('error', (err) => console.error('[pool1] error idle:', err.message));
pool2.on('error', (err) => console.error('[pool2] error idle:', err.message));


const pendiente = {
  paraNode1: [],  
  paraNode2: []   
};


async function isNodeUp(pool) {
  try {
    await Promise.race([
      pool.query('SELECT 1'),
      new Promise((_, reject) =>
        setTimeout(() => reject(new Error('timeout')), 1500)
      )
    ]);
    return true;
  } catch {
    return false;
  }
}

async function sincronizarPendientes(pool, nombre, cola) {
  if (cola.length === 0) return;
  console.log(`[${nombre}] activo — sincronizando ${cola.length} operación(es) pendiente(s)...`);

  const operaciones = cola.splice(0, cola.length);

  for (const op of operaciones) {
    try {
      if (op.tipo === 'insert') {
        await pool.query(
          'INSERT INTO clientes (id, nombre) VALUES ($1, $2) ON CONFLICT (id) DO NOTHING',
          [op.id, op.nombre]
        );
        console.log(`[${nombre}] insert sincronizado — id=${op.id}, nombre="${op.nombre}"`);
      } else if (op.tipo === 'delete') {
        await pool.query('DELETE FROM clientes WHERE id = $1', [op.id]);
        console.log(`[${nombre}] delete sincronizado — id=${op.id}`);
      }
    } catch (err) {
      console.error(`[${nombre}] error al sincronizar id=${op.id}:`, err.message);
      cola.push(op);
    }
  }
}


setInterval(async () => {
  if (pendiente.paraNode1.length > 0 && await isNodeUp(pool1)) {
    await sincronizarPendientes(pool1, 'pool1', pendiente.paraNode1);
  }
  if (pendiente.paraNode2.length > 0 && await isNodeUp(pool2)) {
    await sincronizarPendientes(pool2, 'pool2', pendiente.paraNode2);
  }
}, 5000);


app.get('/clientes', async (req, res) => {
  const node1Up = await isNodeUp(pool1);
  const pool = node1Up ? pool1 : pool2;
  const nombre = node1Up ? 'pool1' : 'pool2';
  try {
    const { rows } = await pool.query('SELECT * FROM clientes ORDER BY id');
    res.json(rows);
  } catch (err) {
    console.error(`[GET /clientes][${nombre}]`, err.message);
    res.status(500).json({ error: err.message });
  }
});


app.post('/clientes', async (req, res) => {
  const { nombre } = req.body;
  if (!nombre?.trim()) return res.status(400).json({ error: 'Falta el nombre' });

  const node1Up = await isNodeUp(pool1);
  const node2Up = await isNodeUp(pool2);

  try {
    if (node1Up) {
      
      const { rows } = await pool1.query(
        'INSERT INTO clientes (nombre) VALUES ($1) RETURNING *',
        [nombre.trim()]
      );
      const resultado = rows[0];

      if (node2Up) {
       
        try {
          await pool2.query(
            'INSERT INTO clientes (id, nombre) VALUES ($1, $2) ON CONFLICT (id) DO NOTHING',
            [resultado.id, resultado.nombre]
          );
        } catch (e) {
          pendiente.paraNode2.push({ tipo: 'insert', id: resultado.id, nombre: resultado.nombre });
          console.warn('[pool2] falló escritura directa, encolado:', e.message);
        }
      } else {
       
        pendiente.paraNode2.push({ tipo: 'insert', id: resultado.id, nombre: resultado.nombre });
        console.log(`[pool2] caído — id=${resultado.id} encolado`);
      }

      return res.status(201).json(resultado);

    } else if (node2Up) {
      
      const { rows } = await pool2.query(
        'INSERT INTO clientes (nombre) VALUES ($1) RETURNING *',
        [nombre.trim()]
      );
      const resultado = rows[0];

      pendiente.paraNode1.push({ tipo: 'insert', id: resultado.id, nombre: resultado.nombre });
      console.log(`[pool1] caído — id=${resultado.id} encolado`);

      return res.status(201).json(resultado);

    } else {
      return res.status(503).json({ error: 'Ambos nodos caídos' });
    }
  } catch (err) {
    console.error('[POST /clientes]', err.message);
    res.status(500).json({ error: err.message });
  }
});


app.delete('/clientes/:id', async (req, res) => {
  const id = parseInt(req.params.id, 10);
  if (isNaN(id)) return res.status(400).json({ error: 'ID inválido' });

  const node1Up = await isNodeUp(pool1);
  const node2Up = await isNodeUp(pool2);

  if (!node1Up && !node2Up) {
    return res.status(503).json({ error: 'Ambos nodos caídos' });
  }

  try {
    let rowCount = 0;

    if (node1Up) {
      const r = await pool1.query('DELETE FROM clientes WHERE id = $1', [id]);
      rowCount = r.rowCount;
    } else {
      pendiente.paraNode1.push({ tipo: 'delete', id });
    }

    if (node2Up) {
      const r = await pool2.query('DELETE FROM clientes WHERE id = $1', [id]);
      if (!node1Up) rowCount = r.rowCount;
    } else {
      pendiente.paraNode2.push({ tipo: 'delete', id });
    }

    if (rowCount === 0 && node1Up) return res.status(404).json({ error: 'Cliente no encontrado' });
    res.json({ mensaje: 'Cliente eliminado' });
  } catch (err) {
    console.error('[DELETE /clientes/:id]', err.message);
    res.status(500).json({ error: err.message });
  }
});


app.use(express.static(path.join(__dirname, '../frontend-angular/dist/frontend-angular/browser')));
app.get('/{*path}', (req, res) => {
  res.sendFile(path.join(__dirname, '../frontend-angular/dist/frontend-angular/browser/index.html'));
});

const PORT = 3000;
app.listen(PORT, () => {
  console.log(`Servidor corriendo en http://localhost:${PORT}`);
  console.log('Sincronización automática activa (cada 5s)');
});
