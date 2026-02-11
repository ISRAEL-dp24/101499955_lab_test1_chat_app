const express = require('express');
const http = require('http');
const socketIo = require('socket.io');
const mongoose = require('mongoose');
const path = require('path');

const User = require('./models/User');
const GroupMessage = require('./models/GroupMessage');
const PrivateMessage = require('./models/PrivateMessage');

const app = express();
const server = http.createServer(app);
const io = socketIo(server);

app.use(express.json());
app.use(express.urlencoded({ extended: true }));
app.use(express.static('public'));
app.use('/views', express.static('views'));


mongoose.connect('mongodb+srv://israelosunkoya_db_user:Israeldb24@cluster0.e25lnzm.mongodb.net/chatapp?appName=Cluster0')
.then(() => console.log('MongoDB Connected'))
.catch(err => console.log('MongoDB Error:', err));

// Socket.io Connection
io.on('connection', (socket) => {
    console.log('New user connected:', socket.id);
    
    // Join Room
    socket.on('joinRoom', (data) => {
        socket.join(data.room);
        console.log(`${data.username} joined room: ${data.room}`);
        
        // Notify room
        socket.to(data.room).emit('message', {
            from_user: 'System',
            message: `${data.username} has joined the room`,
            date_sent: new Date().toLocaleString()
        });
    });

    // Leave Room
    socket.on('leaveRoom', (data) => {
        socket.leave(data.room);
        console.log(`${data.username} left room: ${data.room}`);
        
        // Notify room
        socket.to(data.room).emit('message', {
            from_user: 'System',
            message: `${data.username} has left the room`,
            date_sent: new Date().toLocaleString()
        });
    });

    // Chat Message
    socket.on('chatMessage', async (data) => {
        try {
            // Save message to MongoDB
            const newMessage = new GroupMessage({
                from_user: data.from_user,
                room: data.room,
                message: data.message
            });
            await newMessage.save();

            // Broadcast to room
            io.to(data.room).emit('message', {
                from_user: data.from_user,
                message: data.message,
                room: data.room,
                date_sent: newMessage.date_sent
            });
        } catch (error) {
            console.log('Error saving message:', error);
        }
    });

    // Typing Indicator
    socket.on('typing', (data) => {
        socket.to(data.room).emit('userTyping', { username: data.username });
    });

    socket.on('disconnect', () => {
        console.log('User disconnected:', socket.id);
    });
});

const PORT = 3000;
server.listen(PORT, () => {
    console.log(`Server running on http://localhost:${PORT}`);
});


// API Routes
// Signup Route
app.post('/api/signup', async (req, res) => {
    try {
        const { username, firstname, lastname, password } = req.body;
        
        const existingUser = await User.findOne({ username });
        if (existingUser) {
            return res.status(400).json({ message: 'Username already exists' });
        }

        const newUser = new User({ username, firstname, lastname, password });
        await newUser.save();
        
        res.status(201).json({ message: 'User created successfully' });
    } catch (error) {
        res.status(500).json({ message: 'Server error' });
    }
});

// Login Route
app.post('/api/login', async (req, res) => {
    try {
        const { username, password } = req.body;
        
        const user = await User.findOne({ username, password });
        if (!user) {
            return res.status(400).json({ message: 'Invalid username or password' });
        }

        res.status(200).json({ 
            message: 'Login successful',
            user: {
                username: user.username,
                firstname: user.firstname,
                lastname: user.lastname
            }
        });
    } catch (error) {
        res.status(500).json({ message: 'Server error' });
    }
});

// Get Messages by Room
app.get('/api/messages/:room', async (req, res) => {
    try {
        const messages = await GroupMessage.find({ room: req.params.room }).sort({ date_sent: 1 });
        res.status(200).json(messages);
    } catch (error) {
        res.status(500).json({ message: 'Error fetching messages' });
    }
});

// Default Route
app.get('/', (req, res) => {
    res.sendFile(path.join(__dirname, 'views', 'index.html'));
});