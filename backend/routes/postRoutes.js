const express = require('express');
const router = express.Router();

const {
    getAllPosts,
    getPostById,
    createPost,
    updatePost,
    deletePost,
} = require('../controllers/postController');
const { requireAuth, requireAuthor } = require('../middleware/authMiddleware');

router.get('/', getAllPosts);
router.get('/:id', getPostById);
router.post('/', requireAuth, requireAuthor, createPost);
router.put('/:id', requireAuth, requireAuthor, updatePost);
router.delete('/:id', requireAuth, requireAuthor, deletePost);

module.exports = router;
