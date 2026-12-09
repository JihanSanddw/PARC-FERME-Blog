const crypto = require('node:crypto');
const { promisify } = require('node:util');
const scrypt = promisify(crypto.scrypt);
const db = require('../config/database');
const { signToken } = require('../middleware/authMiddleware');

const hashPassword = async (password) => {
    const salt = crypto.randomBytes(16).toString('hex');
    const derived = await scrypt(password, salt, 64);
    return 'scrypt$' + salt + '$' + derived.toString('hex');
};

const verifyPassword = async (password, stored) => {
    const [algorithm, salt, hash] = String(stored || '').split('$');
    if (algorithm !== 'scrypt' || !salt || !hash) return false;
    const expected = Buffer.from(hash, 'hex');
    const actual = await scrypt(password, salt, expected.length);
    return expected.length === actual.length && crypto.timingSafeEqual(expected, actual);
};

const register = async (req, res) => {
    try {
        const username = String(req.body.username || '').trim();
        const email = String(req.body.email || '').trim().toLowerCase();
        const password = String(req.body.password || '');

        if (username.length < 3 || username.length > 100 ||
            !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ||
            password.length < 8 || password.length > 128) {
            return res.status(400).json({
                success: false,
                message: 'Provide a username (3-100 chars), valid email, and password (8-128 chars)'
            });
        }

        const [existing] = await db.query(
            'SELECT id_user FROM users WHERE email = ? OR username = ? LIMIT 1',
            [email, username]
        );
        if (existing.length) {
            return res.status(409).json({ success: false, message: 'Username or email is already registered' });
        }

        const passwordHash = await hashPassword(password);
        const [result] = await db.query(
            "INSERT INTO users (username, email, password_hash, role, is_active) VALUES (?, ?, ?, 'reader', TRUE)",
            [username, email, passwordHash]
        );

        return res.status(201).json({
            success: true,
            message: 'Reader account created successfully',
            data: { id_user: result.insertId, username, email, role: 'reader' }
        });
    } catch (error) {
        console.error('REGISTER ERROR:', error);
        return res.status(500).json({ success: false, message: 'Failed to register account' });
    }
};

const login = async (req, res) => {
    try {
        const email = String(req.body.email || '').trim().toLowerCase();
        const password = String(req.body.password || '');
        if (!email || !password) {
            return res.status(400).json({ success: false, message: 'Email and password are required' });
        }

        const [rows] = await db.query(
            'SELECT id_user, username, email, password_hash, role, is_active FROM users WHERE email = ? LIMIT 1',
            [email]
        );
        if (!rows.length || !rows[0].is_active || !(await verifyPassword(password, rows[0].password_hash))) {
            return res.status(401).json({ success: false, message: 'Invalid email or password' });
        }

        const user = rows[0];
        const token = signToken({ id_user: user.id_user, role: user.role });
        return res.status(200).json({
            success: true,
            message: 'Login successful',
            data: {
                token,
                user: { id_user: user.id_user, username: user.username, email: user.email, role: user.role }
            }
        });
    } catch (error) {
        console.error('LOGIN ERROR:', error);
        return res.status(500).json({ success: false, message: 'Failed to login' });
    }
};

const getProfile = async (req, res) => {
    try {
        const [rows] = await db.query(
            `SELECT u.id_user, u.username, u.email, u.role, u.created_at,
                    a.id_author, a.name AS author_name, a.bio, a.avatar
             FROM users u
             LEFT JOIN authors a ON a.user_id = u.id_user
             WHERE u.id_user = ? AND u.is_active = TRUE
             LIMIT 1`,
            [req.user.id_user]
        );
        if (!rows.length) {
            return res.status(404).json({ success: false, message: 'Account not found or inactive' });
        }
        return res.status(200).json({ success: true, data: rows[0] });
    } catch (error) {
        console.error('PROFILE ERROR:', error);
        return res.status(500).json({ success: false, message: 'Failed to retrieve profile' });
    }
};

module.exports = { register, login, getProfile };
