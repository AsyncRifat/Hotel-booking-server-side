require('dotenv').config();
const express = require('express');
const cors = require('cors');

const admin = require('firebase-admin');
const { MongoClient, ServerApiVersion, ObjectId } = require('mongodb');
const { getAuth } = require('firebase-admin/auth');

// Initialize Firebase Admin

const decoded = Buffer.from(process.env.FB_SERVICE_KEY, 'base64').toString(
  'utf8'
);

const serviceAccount = JSON.parse(decoded);
admin.initializeApp({
  credential: admin.credential.cert(serviceAccount),
});

// Express App Setup
const app = express();
const port = process.env.PORT || 3000;

// Middleware
app.use(cors());
app.use(express.json());

// token verification
const jwtVerifyToken = async (req, res, next) => {
  const authHeader = req.headers.authorization;

  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return res.status(401).send({ message: 'Unauthorized access' });
  }
  const token = authHeader.split(' ')[1];
  if (!token) {
    return res.status(401).send({ message: 'Unauthorized access' });
  }
  try {
    const decoded = await getAuth().verifyIdToken(token);
    // console.log('inside the token', decoded);

    req.decodedEmail = decoded.email;
    next();
  } catch (error) {
    console.log(error);
    return res.status(401).send({ message: 'Unauthorized access' });
  }
};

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
    const hotelCollection = database.collection('hotels');
    const roomCollection = database.collection('rooms');
    const ordersCollection = database.collection('orders');
    const reviewsCollection = database.collection('reviews');

    app.get('/hotels', async (req, res) => {
      const { sort, limit } = req.query;
      const query = {};
      let cursor = hotelCollection.find(query);
      if (sort === 'rating') {
        cursor = cursor.sort({ rating: -1 });
      }
      if (limit) {
        cursor = cursor.limit(parseInt(limit));
      }
      cursor
        .toArray()
        .then(result => res.send(result))
        .catch(() =>
          res.status(500).send({ error: 'Failed to fetch recipes' })
        );
    });

    app.get('/my-rooms', async (req, res) => {
      const email = req.query.email;
      if (!email) return res.status(400).send({ message: 'Email required' });
      const query = { hr_email: email };
      const result = await hotelCollection.find(query).toArray();
      res.send(result);
    });

    app.get('/hotel-matching-rooms/:id', async (req, res) => {
      const id = req.params.id;

      try {
        const rooms = await roomCollection
          .find({
            hotelId: id,
          })
          .toArray();

        if (rooms.length === 0) {
          return res
            .status(404)
            .json({ message: 'No rooms found for this hotel' });
        }

        res.status(200).json(rooms);
      } catch (error) {
        console.error('Error fetching rooms:', error);
        res
          .status(500)
          .json({ message: 'Internal Server Error', error: error.message });
      }
    });
    app.post('/add-room', async (req, res) => {
      const roomData = req.body;

      const result = await roomCollection.insertOne(roomData);

      res.status(201).send({ ...result, message: 'wow its here' });
    });

    app.get('/rooms/:id', async (req, res) => {
      const id = req.params.id;
      const query = { _id: new ObjectId(id) };

      const room = await hotelCollection.findOne(query);

      if (!room) {
        return res.status(404).send({ error: 'Room not found' });
      }

      if (Array.isArray(room.rating)) {
        const ratings = room.rating;
        const total = ratings.reduce((sum, val) => sum + val, 0);
        const average =
          ratings.length > 0 ? (total / ratings.length).toFixed(1) : 0;

        room.averageRating = parseFloat(average);
        room.totalReview = ratings.length;
      } else {
        room.averageRating = 0;
        room.totalReview = 0;
      }

      res.send(room);
    });

    // update
    app.put('/update-room/:id', async (req, res) => {
      const id = req.params.id;
      const filter = { _id: new ObjectId(id) };
      const options = { upsert: true };
      const updatedRoom = req.body;
      const updatedDoc = {
        $set: updatedRoom,
      };
      const result = await hotelCollection.updateOne(
        filter,
        updatedDoc,
        options
      );
      res.send(result);
    });

    // update review count
    app.patch('/review/:id', async (req, res) => {
      const id = req.params.id;
      const { rating } = req.body;

      const filter = { _id: new ObjectId(id) };

      const updatedDoc = {
        $push: {
          rating: rating,
        },
      };

      const result = await hotelCollection.updateOne(filter, updatedDoc);
      res.send(result);
    });

    // delete
    app.delete('/room-delete/:id', async (req, res) => {
      const id = req.params.id;
      const query = { _id: new ObjectId(id) };
      const result = await hotelCollection.deleteOne(query);
      res.send(result);
    });

    // insert order
    app.post('/order', async (req, res) => {
      const order = req.body;
      const result = await ordersCollection.insertOne(order);
      res.send(result);
    });

    app.get('/details-room', async (req, res) => {
      const id = req.query.id;

      const query = {};
      if (id) {
        query.roomId = id;
      }
      // console.log(id, 'rifat details er jonno');
      const result = await ordersCollection.find(query).toArray();
      res.send(result);
    });

    app.get('/orders', jwtVerifyToken, async (req, res) => {
      const decodedEmail = req.decodedEmail;
      // console.log('email from JWT token ---->', decodedEmail);

      const { email } = req.query;
      // console.log('email from params ---->', email);
      if (!email) {
        return res.status(400).send({ message: 'Email is required in query' });
      }

      // token verify
      if (decodedEmail !== email) {
        return res.status(403).send({ message: 'forbidden access' });
      }

      const query = { email };
      const result = await ordersCollection.find(query).toArray();
      res.send(result);
    });

    // delete
    app.delete('/booking-delete/:id', async (req, res) => {
      const id = req.params.id;
      const query = { _id: new ObjectId(id) };
      const result = await ordersCollection.deleteOne(query);
      res.send(result);
    });

    // for review
    app.post('/set-review', async (req, res) => {
      const review = req.body;

      // console.log(review);

      const result = await reviewsCollection.insertOne(review);
      res.send(result);
    });

    app.get('/customer-review/:id', async (req, res) => {
      const id = req.params.id;

      const allReviews = await reviewsCollection.find().toArray();
      // console.log('All Reviews:', allReviews);

      // console.log(id);

      const matchedReviews = allReviews.filter(review => review.roomId === id);

      // console.log(matchedReviews);
      res.send(matchedReviews);
    });

    // await client.db('admin').command({ ping: 1 });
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
