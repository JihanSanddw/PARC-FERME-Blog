const crypto = require('node:crypto');

const signToken = (payload) => {
    const secret = process.env.JWT_SECRET;
    if (!secret || secret.length < 32) {
        throw new Error('JWT_SECRET must be configured with at least 32 characters');
    }

    const header = Buffer.from(JSON.stringify({ alg: 'HS256', typ: 'JWT' })).toString('base64url');
    const now = Math.floor(Date.now() / 1000);
    const body = Buffer.from(JSON.stringify({
        ...payload,
        iat: now,
        exp: now + (Number(process.env.JWT_EXPIRES_IN_SECONDS) || 86400)
    })).toString('base64url');
    const input = header + '.' + body;
    const signature = crypto.createHmac('sha256', secret).update(input).digest('base64url');
    return input + '.' + signature;
};

const requireAuth = (req, res, next) => {
    try {
        const header = req.headers.authorization || '';
        const [scheme, token] = header.split(' ');
        if (scheme !== 'Bearer' || !token) {
            return res.status(401).json({ success: false, message: 'Authentication required' });
        }

        const parts = token.split('.');
        if (parts.length !== 3) {
            return res.status(401).json({ success: false, message: 'Invalid or expired token' });
        }

        const input = parts[0] + '.' + parts[1];
        const expected = crypto.createHmac('sha256', process.env.JWT_SECRET || '')
            .update(input).digest();
        const actual = Buffer.from(parts[2], 'base64url');
        if (actual.length !== expected.length || !crypto.timingSafeEqual(actual, expected)) {
            return res.status(401).json({ success: false, message: 'Invalid or expired token' });
        }

        const payload = JSON.parse(Buffer.from(parts[1], 'base64url').toString('utf8'));
        if (!payload.exp || payload.exp <= Math.floor(Date.now() / 1000) || !payload.id_user) {
            return res.status(401).json({ success: false, message: 'Invalid or expired token' });
        }

        req.user = { id_user: payload.id_user, role: payload.role };
        next();
    } catch (error) {
        return res.status(401).json({ success: false, message: 'Invalid or expired token' });
    }
};

const requireAuthor = (req, res, next) => {
    if (!req.user || req.user.role !== 'author') {
        return res.status(403).json({ success: false, message: 'Author access required' });
    }
    next();
};

module.exports = { requireAuth, requireAuthor, signToken };
