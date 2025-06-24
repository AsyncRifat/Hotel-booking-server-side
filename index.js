const express = require('express');
require('dotenv').config();
const cors = require('cors');
const port = process.env.PORT || 3000;
const app = express();
const { MongoClient, ServerApiVersion, ObjectId } = require('mongodb');

// Middleware
app.use(cors());
app.use(express.json());

// Create a MongoClient with a MongoClientOptions object to set the Stable API version
const client = new MongoClient(process.env.MONGODB_URI, {
  serverApi: {
    version: ServerApiVersion.v1,
    strict: true,
    deprecationErrors: true,
  },
});
async function run() {
  try {
    const database = client.db('hotel-booking');
    const roomCollection = database.collection('rooms');
    const ordersCollection = database.collection('orders');

    app.get('/rooms', async (req, res) => {
      const allRooms = await roomCollection.find().toArray();
      res.send(allRooms);
    });

    app.post('/add-room', async (req, res) => {
      const roomData = req.body;

      const rating = roomData.rating;
      roomData.rating = parseInt(rating);

      const result = await roomCollection.insertOne(roomData);

      res.status(201).send({ ...result, message: 'wow its here' });
    });

    app.get('/rooms/:id', async (req, res) => {
      const id = req.params.id;
      const query = { _id: new ObjectId(id) };
      const result = await roomCollection.findOne(query);
      res.send(result);
    });

    // insert order
    app.post('/order', async (req, res) => {
      const order = req.body;
      const result = await ordersCollection.insertOne(order);
      res.send(result);
    });

    await client.db('admin').command({ ping: 1 });
    console.log(
      'Pinged your deployment. You successfully connected to MongoDB!'
    );
  } finally {
  }
}
run().catch(console.dir);

app.get('/', (req, res) => {
  res.send('Modern Hotel Booking server on RUNNING...');
});

app.listen(port, () => {
  console.log(`Modern Hotel Booking server on port ${port}`);
});
