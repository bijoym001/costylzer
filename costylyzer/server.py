import requests
from bs4 import BeautifulSoup
import re
import time
import random
from flask import Flask, request, jsonify, send_from_directory, redirect
from flask_cors import CORS
from pymongo import MongoClient
from pymongo.errors import ConnectionFailure
from bson.objectid import ObjectId
from werkzeug.security import generate_password_hash, check_password_hash
from datetime import datetime, timedelta
import os
import jwt
from functools import wraps
import numpy as np
from sklearn.linear_model import LinearRegression
from scipy import stats

app = Flask(__name__)
CORS(app, resources={r"/api/*": {"origins": "*"}})

# ─── CONFIGURATION ────────────────────────────────────────────────────────────
app.config['SECRET_KEY'] = os.environ.get('SECRET_KEY', 'costylyzer-secret-key-2025')
app.config['JSON_SORT_KEYS'] = False

# ─── MONGODB CONNECTION ───────────────────────────────────────────────────────
MONGO_URI = os.environ.get('MONGO_URI', 'mongodb://localhost:27017/costylyzer')
DB_NAME = 'costylyzer'

try:
    client = MongoClient(MONGO_URI, serverSelectionTimeoutMS=5000)
    client.admin.command('ping')
    print("✅ MongoDB Connected")
    db = client[DB_NAME]
    users_collection = db.users
    watchlist_collection = db.watchlist
    price_alerts_collection = db.price_alerts
    search_history_collection = db.search_history
    price_history_collection = db.price_history
    sessions_collection = db.sessions
except ConnectionFailure as e:
    print(f"❌ MongoDB Failed: {e}. Using in-memory storage for demo.")
    db = None
    users_collection = None
    watchlist_collection = None
    price_alerts_collection = None
    search_history_collection = None
    price_history_collection = None
    sessions_collection = None

    # In-memory fallback for demo
    in_memory_users = {}
    in_memory_watchlist = {}
    in_memory_alerts = {}
    in_memory_sessions = {}

# Create indexes for performance
if db is not None:
    try:
        users_collection.create_index('email', unique=True)
        watchlist_collection.create_index([('user_id', 1), ('product_name', 1), ('store', 1)], unique=True)
        price_history_collection.create_index([('product_name', 1), ('store', 1), ('timestamp', -1)])
        price_history_collection.create_index('product_key')
        sessions_collection.create_index('user_id')
        sessions_collection.create_index('token', unique=True)
        sessions_collection.create_index('created_at', expireAfterSeconds=2592000)  # 30 days TTL
    except:
        pass

# ─── PRODUCT DATABASE ─────────────────────────────────────────────────────────

PRODUCT_CATALOGUE = {
    "iphone 15 pro": {
        "name": "Apple iPhone 15 Pro (256GB, Natural Titanium)",
        "category": "Smartphones",
        "brand": "Apple",
        "stores": [
            {"store": "amazon", "price": 134900, "mrp": 144900, "rating": 4.6, "reviews": 12400, "in_stock": True, "delivery_days": 1, "delivery_cost": 0},
            {"store": "flipkart", "price": 132900, "mrp": 144900, "rating": 4.5, "reviews": 18200, "in_stock": True, "delivery_days": 1, "delivery_cost": 0},
            {"store": "croma", "price": 139900, "mrp": 144900, "rating": 4.4, "reviews": 3100, "in_stock": True, "delivery_days": 2, "delivery_cost": 0},
        ],
    },
    "samsung s24": {
        "name": "Samsung Galaxy S24 Ultra (512GB, Titanium Black)",
        "category": "Smartphones",
        "brand": "Samsung",
        "stores": [
            {"store": "amazon", "price": 124999, "mrp": 139999, "rating": 4.5, "reviews": 9300, "in_stock": True, "delivery_days": 1, "delivery_cost": 0},
            {"store": "flipkart", "price": 122999, "mrp": 139999, "rating": 4.6, "reviews": 14100, "in_stock": True, "delivery_days": 1, "delivery_cost": 0},
            {"store": "croma", "price": 127999, "mrp": 139999, "rating": 4.3, "reviews": 2400, "in_stock": True, "delivery_days": 2, "delivery_cost": 0},
        ],
    },
    "sony wh-1000xm5": {
        "name": "Sony WH-1000XM5 Wireless Noise Cancelling Headphones",
        "category": "Audio",
        "brand": "Sony",
        "stores": [
            {"store": "amazon", "price": 29990, "mrp": 39990, "rating": 4.7, "reviews": 8200, "in_stock": True, "delivery_days": 1, "delivery_cost": 0},
            {"store": "flipkart", "price": 29490, "mrp": 39990, "rating": 4.6, "reviews": 6100, "in_stock": True, "delivery_days": 1, "delivery_cost": 0},
            {"store": "croma", "price": 30990, "mrp": 39990, "rating": 4.5, "reviews": 1400, "in_stock": True, "delivery_days": 2, "delivery_cost": 0},
        ],
    },
    "macbook air m2": {
        "name": "Apple MacBook Air 13\" M2 (8GB RAM, 256GB SSD, Midnight)",
        "category": "Laptops",
        "brand": "Apple",
        "stores": [
            {"store": "amazon", "price": 104900, "mrp": 119900, "rating": 4.8, "reviews": 7200, "in_stock": True, "delivery_days": 1, "delivery_cost": 0},
            {"store": "flipkart", "price": 103900, "mrp": 119900, "rating": 4.7, "reviews": 9800, "in_stock": True, "delivery_days": 1, "delivery_cost": 0},
            {"store": "croma", "price": 107900, "mrp": 119900, "rating": 4.6, "reviews": 2100, "in_stock": True, "delivery_days": 2, "delivery_cost": 0},
        ],
    },
    "nike air max": {
        "name": "Nike Air Max 270 Running Shoes (Men's, US 10)",
        "category": "Footwear",
        "brand": "Nike",
        "stores": [
            {"store": "amazon", "price": 8995, "mrp": 12995, "rating": 4.4, "reviews": 4300, "in_stock": True, "delivery_days": 2, "delivery_cost": 0},
            {"store": "flipkart", "price": 8495, "mrp": 12995, "rating": 4.3, "reviews": 3800, "in_stock": True, "delivery_days": 2, "delivery_cost": 0},
            {"store": "myntra", "price": 8997, "mrp": 12995, "rating": 4.5, "reviews": 5100, "in_stock": True, "delivery_days": 3, "delivery_cost": 0},
        ],
    },
}

# ─── PRICE HISTORY ENGINE ─────────────────────────────────────────────────────

def generate_price_history(base_price: float, high_price: float, months: int = 12) -> list[dict]:
    """Simulate realistic price history with trends, dips, and sale events."""
    points = []
    base_date = datetime.now() - timedelta(days=months * 30)
    n_points = months * 4  # weekly data points

    for i in range(n_points):
        t = i / n_points
        # Gradual decline with noise
        base = high_price - (high_price - base_price) * t * 0.6
        noise = random.gauss(0, (high_price - base_price) * 0.07)
        # Occasional sale events
        if random.random() < 0.08:
            noise -= (high_price - base_price) * random.uniform(0.05, 0.15)
        price = max(base_price * 0.9, min(high_price, base + noise))
        date = base_date + timedelta(days=i * 7)
        points.append({
            "date": date.strftime("%Y-%m-%d"),
            "price": round(price),
            "store": random.choice(["amazon", "flipkart", "croma"]),
        })

    # Last point is current best price
    points[-1]["price"] = base_price
    return points


def get_price_stats(history: list[dict]) -> dict:
    prices = [p["price"] for p in history]
    return {
        "all_time_low": min(prices),
        "all_time_high": max(prices),
        "current": prices[-1],
        "avg_90d": round(sum(prices[-12:]) / min(12, len(prices))),
        "drop_from_high_pct": round((1 - prices[-1] / max(prices)) * 100, 1),
        "vs_avg_pct": round((prices[-1] / (sum(prices) / len(prices)) - 1) * 100, 1),
    }

STORES = {
    "amazon": {"name": "Amazon", "emoji": "🛒", "color": "#FF9900"},
    "flipkart": {"name": "Flipkart", "emoji": "📱", "color": "#1f41fb"},
    "croma": {"name": "Croma", "emoji": "🏪", "color": "#d21e1e"},
    "reliance": {"name": "Reliance Digital", "emoji": "🏬", "color": "#003d82"},
    "myntra": {"name": "Myntra", "emoji": "👗", "color": "#ff205e"},
}

COUPONS_DB = [
    {"store": "amazon", "code": "SAVE15AMZ", "discount": "15% off on Electronics", "min_order": 10000},
    {"store": "flipkart", "code": "FLIP10OFF", "discount": "₹500 instant discount", "min_order": 5000},
    {"store": "myntra", "code": "STYLE30", "discount": "30% off all Nike & Adidas", "min_order": 1999},
]

TRENDING_DB = [
    {"query": "iphone 15 pro", "rank": 1, "searches": 48200},
    {"query": "samsung s24", "rank": 2, "searches": 39100},
    {"query": "google pixel 8", "rank": 3, "searches": 35800},
    {"query": "sony headphones", "rank": 4, "searches": 28400},
    {"query": "airpods pro", "rank": 5, "searches": 26100},
    {"query": "bose headphones", "rank": 6, "searches": 21900},
    {"query": "macbook air", "rank": 7, "searches": 22300},
    {"query": "dell xps laptop", "rank": 8, "searches": 19800},
    {"query": "asus rog gaming laptop", "rank": 9, "searches": 18200},
    {"query": "nike shoes", "rank": 10, "searches": 18700},
    {"query": "adidas sports shoes", "rank": 11, "searches": 17300},
    {"query": "puma casual shoes", "rank": 12, "searches": 14900},
    {"query": "dyson vacuum", "rank": 13, "searches": 16200},
    {"query": "robot vacuum cleaner", "rank": 14, "searches": 15500},
    {"query": "ps5 console", "rank": 15, "searches": 14800},
    {"query": "xbox series x", "rank": 16, "searches": 13200},
    {"query": "nintendo switch", "rank": 17, "searches": 12600},
    {"query": "apple watch ultra", "rank": 18, "searches": 11900},
    {"query": "samsung galaxy watch", "rank": 19, "searches": 10800},
    {"query": "ipad pro tablet", "rank": 20, "searches": 10200},
    {"query": "samsung galaxy tab", "rank": 21, "searches": 9500},
    {"query": "gopro action camera", "rank": 22, "searches": 8900},
    {"query": "dji drone", "rank": 23, "searches": 8300},
    {"query": "canon dslr camera", "rank": 24, "searches": 7800},
]

# ─── JWT TOKEN REQUIRED DECORATOR ─────────────────────────────────────────────

def token_required(f):
    @wraps(f)
    def decorated(*args, **kwargs):
        token = request.headers.get('Authorization')
        if not token:
            return jsonify({'error': 'Token missing'}), 401
        try:
            token = token.split(' ')[1] if ' ' in token else token
            data = jwt.decode(token, app.config['SECRET_KEY'], algorithms=['HS256'])
            current_user = ObjectId(data['user_id'])
        except:
            return jsonify({'error': 'Invalid token'}), 401
        return f(current_user, *args, **kwargs)
    return decorated

# ─── AUTH ROUTES ──────────────────────────────────────────────────────────────

@app.route('/api/auth/signup', methods=['POST'])
def signup():
    data = request.get_json()
    if not data or not data.get('email') or not data.get('password'):
        return jsonify({'error': 'Email and password required'}), 400

    email = data['email'].lower().strip()
    password = data['password']
    name = data.get('name', '').strip()
    
    if len(password) < 6:
        return jsonify({'error': 'Password must be at least 6 characters'}), 400
    
    if not name:
        return jsonify({'error': 'Name is required'}), 400

    if users_collection is not None:
        if users_collection.find_one({'email': email}):
            return jsonify({'error': 'User already exists with this email'}), 409

        hashed_password = generate_password_hash(password)
        user_doc = {
            'email': email,
            'password': hashed_password,
            'name': name,
            'created_at': datetime.utcnow(),
            'updated_at': datetime.utcnow(),
            'preferences': {'currency': 'INR', 'notifications': True},
            'verified': False
        }

        try:
            result = users_collection.insert_one(user_doc)
            user_id = str(result.inserted_id)
        except Exception as e:
            return jsonify({'error': f'Signup failed: {str(e)}'}), 500
    else:
        # In-memory fallback
        if email in in_memory_users:
            return jsonify({'error': 'User already exists with this email'}), 409
        
        hashed_password = generate_password_hash(password)
        user_id = str(len(in_memory_users) + 1)
        in_memory_users[email] = {
            'id': user_id,
            'email': email,
            'password': hashed_password,
            'name': name,
            'created_at': datetime.utcnow(),
            'preferences': {'currency': 'INR', 'notifications': True},
            'verified': False
        }
    
    # Create JWT token
    token = jwt.encode({
        'user_id': user_id,
        'email': email,
        'exp': datetime.utcnow() + timedelta(days=30)
    }, app.config['SECRET_KEY'], algorithm='HS256')
    
    # Record session
    if sessions_collection is not None:
        sessions_collection.insert_one({
            'user_id': ObjectId(user_id),
            'token': token,
            'created_at': datetime.utcnow(),
            'ip_address': request.remote_addr,
            'user_agent': request.headers.get('User-Agent', ''),
            'active': True
        })
    else:
        in_memory_sessions[token] = {
            'user_id': user_id,
            'token': token,
            'created_at': datetime.utcnow(),
            'active': True
        }

    return jsonify({
        'message': 'Signup successful',
        'token': token,
        'user': {
            'id': user_id,
            'email': email,
            'name': name
        }
    }), 201

@app.route('/api/auth/login', methods=['GET', 'POST'])
def login():
    if request.method == 'GET':
        return redirect('/login')

    data = request.get_json()
    if not data or not data.get('email') or not data.get('password'):
        return jsonify({'error': 'Email and password required'}), 400

    email = data['email'].lower().strip()
    password = data['password']

    if users_collection is not None:
        user = users_collection.find_one({'email': email})
        if not user:
            return jsonify({'error': 'Invalid email or password'}), 401
        
        if not check_password_hash(user['password'], password):
            return jsonify({'error': 'Invalid email or password'}), 401

        user_id = str(user['_id'])
        
        # Update last login
        users_collection.update_one(
            {'_id': ObjectId(user_id)},
            {'$set': {'last_login': datetime.utcnow()}}
        )
    else:
        # In-memory fallback
        user = in_memory_users.get(email)
        if not user:
            return jsonify({'error': 'Invalid email or password'}), 401
        
        if not check_password_hash(user['password'], password):
            return jsonify({'error': 'Invalid email or password'}), 401

        user_id = user['id']

    # Create JWT token
    token = jwt.encode({
        'user_id': user_id,
        'email': email,
        'exp': datetime.utcnow() + timedelta(days=30)
    }, app.config['SECRET_KEY'], algorithm='HS256')
    
    # Record session
    if sessions_collection is not None:
        sessions_collection.insert_one({
            'user_id': ObjectId(user_id),
            'token': token,
            'created_at': datetime.utcnow(),
            'ip_address': request.remote_addr,
            'user_agent': request.headers.get('User-Agent', ''),
            'active': True
        })
    else:
        in_memory_sessions[token] = {
            'user_id': user_id,
            'token': token,
            'created_at': datetime.utcnow(),
            'active': True
        }

    return jsonify({
        'message': 'Login successful',
        'token': token,
        'user': {
            'id': user_id,
            'email': email,
            'name': user.get('name', '')
        }
    }), 200

@app.route('/api/auth/validate-token', methods=['GET'])
def validate_token():
    """Validate if JWT token is valid"""
    token = request.headers.get('Authorization')
    if not token:
        return jsonify({'error': 'Token missing', 'valid': False}), 401
    
    try:
        token = token.split(' ')[1] if ' ' in token else token
        data = jwt.decode(token, app.config['SECRET_KEY'], algorithms=['HS256'])
        if users_collection:
            user = users_collection.find_one({'_id': ObjectId(data['user_id'])})
            if user:
                return jsonify({
                    'valid': True,
                    'user': {
                        'id': str(user['_id']),
                        'email': user['email'],
                        'name': user.get('name', '')
                    }
                }), 200
    except:
        pass
    
    return jsonify({'error': 'Invalid token', 'valid': False}), 401

@app.route('/api/auth/logout', methods=['POST'])
def logout():
    """Logout endpoint - invalidate session"""
    token = request.headers.get('Authorization')
    
    if token and sessions_collection is not None:
        try:
            token = token.split(' ')[1] if ' ' in token else token
            sessions_collection.update_one(
                {'token': token},
                {'$set': {'active': False, 'ended_at': datetime.utcnow()}}
            )
        except:
            pass
    
    return jsonify({'message': 'Logged out successfully'}), 200

@app.route('/api/auth/sessions', methods=['GET'])
@token_required
def get_sessions(current_user):
    """Get all active sessions for current user"""
    if sessions_collection is None:
        return jsonify([])
    
    try:
        sessions = list(sessions_collection.find({
            'user_id': current_user,
            'active': True
        }).sort('created_at', -1))
        
        for session in sessions:
            session['_id'] = str(session['_id'])
            session['user_id'] = str(session['user_id'])
        
        return jsonify(sessions), 200
    except Exception as e:
        return jsonify({'error': str(e)}), 500

@app.route('/api/auth/sessions/<session_id>', methods=['DELETE'])
@token_required
def logout_session(current_user, session_id):
    """Logout specific session"""
    if sessions_collection is None:
        return jsonify({'error': 'Database not connected'}), 500
    
    try:
        result = sessions_collection.update_one(
            {
                '_id': ObjectId(session_id),
                'user_id': current_user
            },
            {'$set': {'active': False, 'ended_at': datetime.utcnow()}}
        )
        
        if result.modified_count == 0:
            return jsonify({'error': 'Session not found'}), 404
        
        return jsonify({'message': 'Session logged out'}), 200
    except Exception as e:
        return jsonify({'error': str(e)}), 500

@app.route('/api/auth/logout-all', methods=['POST'])
@token_required
def logout_all(current_user):
    """Logout all sessions for user"""
    if sessions_collection is None:
        return jsonify({'error': 'Database not connected'}), 500
    
    try:
        result = sessions_collection.update_many(
            {'user_id': current_user},
            {'$set': {'active': False, 'ended_at': datetime.utcnow()}}
        )
        
        return jsonify({
            'message': f'Logged out {result.modified_count} sessions'
        }), 200
    except Exception as e:
        return jsonify({'error': str(e)}), 500

@app.route('/api/auth/refresh-token', methods=['POST'])
def refresh_token():
    """Refresh JWT token"""
    token = request.headers.get('Authorization')
    if not token:
        return jsonify({'error': 'Token missing'}), 401
    
    try:
        token = token.split(' ')[1] if ' ' in token else token
        data = jwt.decode(token, app.config['SECRET_KEY'], algorithms=['HS256'])
        
        user_id = data['user_id']
        email = data['email']
        
        # Issue new token
        new_token = jwt.encode({
            'user_id': user_id,
            'email': email,
            'exp': datetime.utcnow() + timedelta(days=30)
        }, app.config['SECRET_KEY'], algorithm='HS256')
        
        return jsonify({
            'message': 'Token refreshed',
            'token': new_token
        }), 200
    except:
        return jsonify({'error': 'Invalid token'}), 401

@app.route('/api/auth/change-password', methods=['POST'])
@token_required
def change_password(current_user):
    """Change user password"""
    if users_collection is None:
        return jsonify({'error': 'Database not connected'}), 500
    
    data = request.get_json()
    old_password = data.get('old_password', '')
    new_password = data.get('new_password', '')
    
    if not old_password or not new_password:
        return jsonify({'error': 'Old and new password required'}), 400
    
    if len(new_password) < 6:
        return jsonify({'error': 'New password must be at least 6 characters'}), 400
    
    user = users_collection.find_one({'_id': current_user})
    if not user:
        return jsonify({'error': 'User not found'}), 404
    
    # Verify old password
    if not check_password_hash(user['password'], old_password):
        return jsonify({'error': 'Incorrect old password'}), 401
    
    # Update password
    new_hashed = generate_password_hash(new_password)
    users_collection.update_one({'_id': current_user}, {'$set': {'password': new_hashed}})
    
    return jsonify({'message': 'Password changed successfully'}), 200

@app.route('/api/auth/forgot-password', methods=['POST'])
def forgot_password():
    """Request password reset (sends email link in production)"""
    if users_collection is None:
        return jsonify({'error': 'Database not connected'}), 500
    
    data = request.get_json()
    email = data.get('email', '').lower().strip()
    
    if not email:
        return jsonify({'error': 'Email required'}), 400
    
    user = users_collection.find_one({'email': email})
    if not user:
        return jsonify({'message': 'If email exists, reset link sent'}), 200
    
    # Generate password reset token (24 hour expiry)
    reset_token = jwt.encode({
        'user_id': str(user['_id']),
        'purpose': 'password_reset',
        'exp': datetime.utcnow() + timedelta(hours=24)
    }, app.config['SECRET_KEY'], algorithm='HS256')
    
    # In production, send email with reset link containing this token
    # For now, return token (client should save and use it)
    return jsonify({
        'message': 'Password reset link sent to email',
        'reset_token': reset_token  # In production, don't return this in response
    }), 200

@app.route('/api/auth/reset-password', methods=['POST'])
def reset_password():
    """Reset password using reset token"""
    if users_collection is None:
        return jsonify({'error': 'Database not connected'}), 500
    
    data = request.get_json()
    reset_token = data.get('reset_token', '')
    new_password = data.get('new_password', '')
    
    if not reset_token or not new_password:
        return jsonify({'error': 'Reset token and new password required'}), 400
    
    if len(new_password) < 6:
        return jsonify({'error': 'Password must be at least 6 characters'}), 400
    
    try:
        token_data = jwt.decode(reset_token, app.config['SECRET_KEY'], algorithms=['HS256'])
        
        if token_data.get('purpose') != 'password_reset':
            return jsonify({'error': 'Invalid token'}), 401
        
        user_id = ObjectId(token_data['user_id'])
        new_hashed = generate_password_hash(new_password)
        
        result = users_collection.update_one(
            {'_id': user_id},
            {'$set': {'password': new_hashed}}
        )
        
        if result.modified_count == 0:
            return jsonify({'error': 'User not found'}), 404
        
        return jsonify({'message': 'Password reset successfully'}), 200
    except:
        return jsonify({'error': 'Invalid or expired token'}), 401

# ─── PRODUCT SEARCH ───────────────────────────────────────────────────────────

@app.route('/api/products/search', methods=['GET'])
def search_products():
    query = request.args.get('q', '').strip()
    if not query:
        return jsonify({'error': 'Query required'}), 400

    results = []
    q_lower = query.lower()
    
    for key, product in PRODUCT_CATALOGUE.items():
        if q_lower in key or q_lower in product['name'].lower():
            prices = [s['price'] for s in product['stores']]
            mrps = [s['mrp'] for s in product['stores']]
            price_history = generate_price_history(min(prices), max(mrps))
            results.append({
                'key': key,
                'name': product['name'],
                'category': product['category'],
                'brand': product['brand'],
                'stores': product['stores'],
                'price_history': price_history,
                'stats': get_price_stats(price_history),
                'best_price': min(prices),
            })

    return jsonify(results)

@app.route('/api/products/<product_key>', methods=['GET'])
def get_product(product_key):
    product = PRODUCT_CATALOGUE.get(product_key.lower())
    if not product:
        return jsonify({'error': 'Not found'}), 404

    prices = [s['price'] for s in product['stores']]
    return jsonify({
        'name': product['name'],
        'category': product['category'],
        'brand': product['brand'],
        'stores': product['stores'],
        'best_price': min(prices),
        'best_deal': min(product['stores'], key=lambda s: s['price'])
    })

# ─── WATCHLIST ─────────────────────────────────────────────────────────────────

@app.route('/api/watchlist', methods=['GET'])
@token_required
def get_watchlist(current_user):
    if watchlist_collection is None:
        return jsonify([])

    items = list(watchlist_collection.find({'user_id': current_user}))
    for item in items:
        item['_id'] = str(item['_id'])
        item['user_id'] = str(item['user_id'])
    return jsonify(items)

@app.route('/api/watchlist', methods=['POST'])
@token_required
def add_to_watchlist(current_user):
    if watchlist_collection is None:
        return jsonify({'error': 'Database not connected'}), 500

    data = request.get_json()
    if not data.get('product_name') or not data.get('store'):
        return jsonify({'error': 'Missing fields'}), 400

    existing = watchlist_collection.find_one({
        'user_id': current_user,
        'product_name': data['product_name'],
        'store': data['store']
    })

    if existing:
        return jsonify({'error': 'Already watching'}), 409

    item = {
        'user_id': current_user,
        'product_name': data['product_name'],
        'store': data['store'],
        'current_price': data.get('current_price', 0),
        'added_at': datetime.utcnow()
    }

    result = watchlist_collection.insert_one(item)
    item['_id'] = str(result.inserted_id)
    return jsonify(item), 201

@app.route('/api/watchlist/<item_id>', methods=['DELETE'])
@token_required
def remove_from_watchlist(current_user, item_id):
    if watchlist_collection is None:
        return jsonify({'error': 'Database'}), 500

    result = watchlist_collection.delete_one({
        '_id': ObjectId(item_id),
        'user_id': current_user
    })

    return jsonify({'message': 'Removed'}) if result.deleted_count else jsonify({'error': 'Not found'}), 404

# ─── PRICE ALERTS ──────────────────────────────────────────────────────────────

@app.route('/api/alerts', methods=['GET'])
@token_required
def get_alerts(current_user):
    if price_alerts_collection is None:
        return jsonify([])

    alerts = list(price_alerts_collection.find({'user_id': current_user}))
    for alert in alerts:
        alert['_id'] = str(alert['_id'])
        alert['user_id'] = str(alert['user_id'])
    return jsonify(alerts)

@app.route('/api/alerts', methods=['POST'])
@token_required
def create_alert(current_user):
    if price_alerts_collection is None:
        return jsonify({'error': 'Database'}), 500

    data = request.get_json()
    if not data.get('product_name') or not data.get('target_price'):
        return jsonify({'error': 'Missing fields'}), 400

    alert = {
        'user_id': current_user,
        'product_name': data['product_name'],
        'target_price': data['target_price'],
        'stores': data.get('stores', ['amazon', 'flipkart']),
        'created_at': datetime.utcnow()
    }

    result = price_alerts_collection.insert_one(alert)
    alert['_id'] = str(result.inserted_id)
    return jsonify(alert), 201

@app.route('/api/alerts/<alert_id>', methods=['DELETE'])
@token_required
def delete_alert(current_user, alert_id):
    if price_alerts_collection is None:
        return jsonify({'error': 'Database'}), 500

    result = price_alerts_collection.delete_one({
        '_id': ObjectId(alert_id),
        'user_id': current_user
    })

    return jsonify({'message': 'Deleted'}) if result.deleted_count else jsonify({'error': 'Not found'}), 404

# ─── COUPONS & TRENDING ────────────────────────────────────────────────────────

@app.route('/api/coupons', methods=['GET'])
def get_coupons():
    return jsonify(COUPONS_DB)

@app.route('/api/trending', methods=['GET'])
def get_trending():
    limit = request.args.get('limit', 5, type=int)
    return jsonify(sorted(TRENDING_DB, key=lambda x: x['searches'], reverse=True)[:limit])

# ─── CAB COMPARISON ────────────────────────────────────────────────────────────

@app.route('/api/cab/compare', methods=['POST'])
def compare_cabs():
    data = request.get_json()
    dist = data.get('distance', 10)
    dur = data.get('duration', 25)
    surge = data.get('surge', 1.0)

    cabs = {
        "Ola Mini": {"base": 49, "per_km": 11, "per_min": 1.5},
        "Uber Go": {"base": 55, "per_km": 12, "per_min": 1.6},
        "Rapido": {"base": 25, "per_km": 6, "per_min": 0.8},
        "BluSmart": {"base": 65, "per_km": 13, "per_min": 1.8},
    }

    results = []
    for service, rates in cabs.items():
        fare = rates['base'] + dist * rates['per_km'] + dur * rates['per_min']
        fare = round(fare * surge)
        results.append({'service': service, 'fare': fare})

    return jsonify(sorted(results, key=lambda x: x['fare']))

# ─── GROCERY COMPARISON ────────────────────────────────────────────────────────

@app.route('/api/grocery/compare', methods=['GET'])
def compare_grocery():
    item = request.args.get('item', '').lower().strip()

    grocery_db = {
        "tata salt 1kg": {"Blinkit": 22, "Zepto": 21, "JioMart": 19},
        "amul butter": {"Blinkit": 285, "Zepto": 282, "JioMart": 280},
        "onion 1kg": {"Blinkit": 45, "Zepto": 42, "JioMart": 38},
    }

    for key, prices in grocery_db.items():
        if item in key.lower():
            best = min(prices, key=prices.get)
            return jsonify({
                'item': key,
                'prices': prices,
                'best_store': best,
                'best_price': prices[best],
                'savings': max(prices.values()) - min(prices.values())
            })

    return jsonify({'error': 'Not found'}), 404

# ─── USER PROFILE ──────────────────────────────────────────────────────────────

@app.route('/api/user/profile', methods=['GET'])
@token_required
def get_profile(current_user):
    if users_collection is None:
        return jsonify({'error': 'Database'}), 500

    user = users_collection.find_one({'_id': current_user})
    if not user:
        return jsonify({'error': 'Not found'}), 404

    return jsonify({
        'id': str(user['_id']),
        'email': user['email'],
        'name': user.get('name', ''),
        'created_at': user.get('created_at')
    })

@app.route('/api/user/profile', methods=['PUT'])
@token_required
def update_profile(current_user):
    if users_collection is None:
        return jsonify({'error': 'Database'}), 500

    data = request.get_json()
    update = {}
    if 'name' in data:
        update['name'] = data['name']
    if 'preferences' in data:
        update['preferences'] = data['preferences']

    if update:
        users_collection.update_one({'_id': current_user}, {'$set': update})

    return jsonify({'message': 'Updated'})

# ─── AI PRICE ADVISOR ──────────────────────────────────────────────────────────

@app.route('/api/ai/price-advisor', methods=['POST'])
def ai_price_advisor():
    """AI-powered price analysis and recommendations"""
    data = request.get_json()
    product_name = data.get('product_name', '')
    prices = data.get('prices', [])
    
    if not product_name or not prices:
        return jsonify({'error': 'Product name and prices required'}), 400
    
    try:
        # Price analysis
        prices_list = [float(p) for p in prices]
        avg_price = sum(prices_list) / len(prices_list) if prices_list else 0
        min_price = min(prices_list) if prices_list else 0
        max_price = max(prices_list) if prices_list else 0
        price_diff = max_price - min_price
        savings_pct = round((price_diff / max_price * 100) if max_price > 0 else 0, 1)
        
        # AI Recommendations
        recommendation = "BUY_NOW"  # Default
        confidence = 85
        reason = ""
        
        if avg_price > 50000:
            recommendation = "WAIT"
            confidence = 75
            reason = "High-value item. Consider waiting for seasonal sales (Diwali, Christmas)"
        elif savings_pct > 20:
            recommendation = "BUY_NOW"
            confidence = 90
            reason = f"Significant price variation ({savings_pct}%) detected. Best time to buy!"
        elif price_diff < 500:
            recommendation = "BUY_NOW"
            confidence = 80
            reason = "Prices are stable. Safe to purchase anytime"
        else:
            recommendation = "GOOD_DEAL"
            confidence = 78
            reason = "Moderate price variation. Check current offers before buying"
        
        # Store recommendations
        best_stores = ["Amazon", "Flipkart"]
        if min_price < 10000:
            best_stores = ["Blinkit", "Zepto", "JioMart"]
        
        return jsonify({
            'product': product_name,
            'analysis': {
                'avg_price': round(avg_price),
                'best_price': min_price,
                'highest_price': max_price,
                'savings_potential': round(price_diff),
                'savings_percentage': savings_pct
            },
            'recommendation': {
                'action': recommendation,
                'confidence': confidence,
                'reason': reason
            },
            'insights': [
                f"Price range: ₹{min_price:,} - ₹{max_price:,}",
                f"Save up to ₹{price_diff:,} ({savings_pct}%) by comparing stores",
                f"Average price: ₹{avg_price:,.0f}",
                f"Best time: Seasonal sales & flash deals for 40-50% discounts"
            ],
            'best_stores': best_stores,
            'tips': [
                "✓ Set price alerts to get notifications when price drops",
                "✓ Use coupon codes for additional savings",
                "✓ Check delivery costs - free shipping saves money",
                "✓ Compare prices across at least 3 stores before buying",
                "✓ EMI options available for high-value products"
            ]
        }), 200
        
    except Exception as e:
        return jsonify({'error': str(e)}), 500

@app.route('/api/ai/chat', methods=['POST'])
def ai_chat():
    """AI Chat for product questions"""
    data = request.get_json()
    question = data.get('question', '').lower()
    product_name = data.get('product_name', '')
    
    if not question:
        return jsonify({'error': 'Question required'}), 400
    
    try:
        responses = {
            'best price': f"The best price for {product_name} is usually found during flash sales on Flipkart, Amazon, or specialized retailers.",
            'rating': f"Check product ratings on each store. Higher-rated {product_name} variants are usually more reliable.",
            'delivery': "Most major retailers offer free delivery on orders above ₹499. Express delivery available in metros.",
            'return': "Return policy typically allows 7-30 days return/exchange depending on the store. Original packaging required.",
            'warranty': f"{product_name} usually comes with manufacturer warranty of 1-2 years covering manufacturing defects.",
            'emi': "Yes, EMI options available for purchases above ₹10,000 with eligible credit/debit cards.",
            'coupon': "Use promo codes for 5-20% additional discounts. Check store coupons section before checkout.",
            'fake': "Buy from authorized retailers to ensure genuine products. Check seller ratings and reviews.",
        }
        
        answer = "I can help you with product information. "
        for key, response in responses.items():
            if key in question:
                answer = response
                break
        else:
            answer += f"For general queries about {product_name}, compare features, prices, and customer reviews across different stores."
        
        return jsonify({
            'answer': answer,
            'related_questions': [
                'What is the best price?',
                'What is the warranty?',
                'Is EMI available?',
                'How is the delivery?',
                'What about returns?'
            ]
        }), 200
        
    except Exception as e:
        return jsonify({'error': str(e)}), 500

# ─── PRICE PREDICTION & HISTORY ────────────────────────────────────────────────

def record_price_history(product_name, product_key, prices_dict, store=None):
    """Record price history for trend analysis"""
    if price_history_collection is None:
        return False
    
    try:
        history_doc = {
            'product_name': product_name.lower(),
            'product_key': product_key.lower() if product_key else product_name.lower(),
            'timestamp': datetime.utcnow(),
            'prices': prices_dict,
            'store': store,
            'recorded_at': datetime.utcnow()
        }
        
        price_history_collection.insert_one(history_doc)
        return True
    except Exception as e:
        print(f"❌ Price history recording failed: {e}")
        return False

def predict_price_trend(product_name, product_key=None, days_ahead=7):
    """Predict future prices using linear regression"""
    if price_history_collection is None:
        return {'error': 'Database not connected'}
    
    try:
        search_key = product_key or product_name
        
        # Get historical price data (last 60 days)
        sixty_days_ago = datetime.utcnow() - timedelta(days=60)
        history_data = list(price_history_collection.find({
            'product_key': search_key.lower(),
            'timestamp': {'$gte': sixty_days_ago}
        }).sort('timestamp', 1))
        
        if len(history_data) < 3:
            return {
                'product': product_name,
                'status': 'insufficient_data',
                'message': f'Need at least 3 historical data points (found {len(history_data)})',
                'minimum_records_needed': 3
            }
        
        # Prepare data for regression
        timestamps = []
        prices = []
        
        for entry in history_data:
            timestamps.append(entry['timestamp'])
            # Extract average price from the prices dict
            if isinstance(entry.get('prices'), dict):
                store_prices = [p for p in entry['prices'].values() if isinstance(p, (int, float))]
                if store_prices:
                    prices.append(sum(store_prices) / len(store_prices))
        
        if len(prices) < 3:
            return {
                'product': product_name,
                'status': 'insufficient_data',
                'message': 'Not enough valid price data for prediction'
            }
        
        # Convert timestamps to numeric values (days since first date)
        first_date = timestamps[0]
        X = np.array([(t - first_date).days for t in timestamps]).reshape(-1, 1)
        y = np.array(prices)
        
        # Fit linear regression model
        model = LinearRegression()
        model.fit(X, y)
        
        # Calculate statistics
        slope = model.coef_[0]
        current_price = y[-1]
        
        # Predict prices for next 7 days
        days_from_start = (timestamps[-1] - first_date).days
        future_X = np.array([[days_from_start + i for i in range(1, days_ahead + 1)]]).reshape(-1, 1)
        future_predictions = model.predict(future_X)
        
        # Determine trend
        if slope > 0:
            trend = 'INCREASING'
            trend_emoji = '📈'
        elif slope < 0:
            trend = 'DECREASING'
            trend_emoji = '📉'
        else:
            trend = 'STABLE'
            trend_emoji = '➡️'
        
        # Calculate confidence based on R² score
        y_pred = model.predict(X)
        ss_res = np.sum((y - y_pred) ** 2)
        ss_tot = np.sum((y - np.mean(y)) ** 2)
        r_squared = 1 - (ss_res / ss_tot) if ss_tot > 0 else 0
        confidence = max(0, min(100, int(r_squared * 100)))
        
        # Generate recommendation
        predicted_price = future_predictions[0]
        price_change = predicted_price - current_price
        change_percentage = (price_change / current_price * 100) if current_price > 0 else 0
        
        if change_percentage < -5:
            recommendation = 'WAIT'
            reason = f'Prices expected to drop by {abs(change_percentage):.1f}% in next 7 days'
        elif change_percentage > 5:
            recommendation = 'BUY_NOW'
            reason = f'Prices expected to increase by {change_percentage:.1f}% in next 7 days'
        else:
            recommendation = 'STABLE'
            reason = 'Price expected to remain stable'
        
        return {
            'product': product_name,
            'status': 'success',
            'current_price': round(current_price, 2),
            'trend': {
                'direction': trend,
                'emoji': trend_emoji,
                'slope': round(slope, 2),
                'daily_change': f"₹{slope:.2f}/day"
            },
            'prediction': {
                'next_7_days': [
                    {
                        'day': i + 1,
                        'predicted_price': round(float(price), 2),
                        'price_change': round(float(price) - current_price, 2),
                        'change_percentage': round((float(price) - current_price) / current_price * 100, 2) if current_price > 0 else 0
                    }
                    for i, price in enumerate(future_predictions)
                ]
            },
            'recommendation': {
                'action': recommendation,
                'reason': reason,
                'confidence': confidence
            },
            'statistics': {
                'data_points': len(history_data),
                'days_analyzed': (timestamps[-1] - timestamps[0]).days,
                'min_price': round(min(prices), 2),
                'max_price': round(max(prices), 2),
                'avg_price': round(sum(prices) / len(prices), 2),
                'price_volatility': round(np.std(prices), 2)
            }
        }
        
    except Exception as e:
        print(f"❌ Price prediction failed: {e}")
        return {'error': f'Prediction failed: {str(e)}', 'status': 'error'}

@app.route('/api/price-history', methods=['POST'])
def add_price_history():
    """Record price history for a product"""
    if price_history_collection is None:
        return jsonify({'error': 'Database not connected'}), 500
    
    data = request.get_json()
    product_name = data.get('product_name', '').strip()
    product_key = data.get('product_key', '').strip()
    prices = data.get('prices', {})
    
    if not product_name or not prices:
        return jsonify({'error': 'Product name and prices required'}), 400
    
    try:
        # Ensure prices are numeric
        valid_prices = {k: float(v) for k, v in prices.items() if isinstance(v, (int, float))}
        
        success = record_price_history(product_name, product_key, valid_prices)
        
        if success:
            return jsonify({
                'message': 'Price history recorded',
                'product': product_name,
                'prices_recorded': len(valid_prices)
            }), 201
        else:
            return jsonify({'error': 'Failed to record price history'}), 500
            
    except Exception as e:
        return jsonify({'error': str(e)}), 400

@app.route('/api/price-history/<product_key>', methods=['GET'])
def get_price_history(product_key):
    """Get historical price data for a product"""
    if price_history_collection is None:
        return jsonify({'error': 'Database not connected'}), 500
    
    try:
        days = request.args.get('days', 30, type=int)
        start_date = datetime.utcnow() - timedelta(days=days)
        
        history = list(price_history_collection.find({
            'product_key': product_key.lower(),
            'timestamp': {'$gte': start_date}
        }).sort('timestamp', 1))
        
        for item in history:
            item['_id'] = str(item['_id'])
        
        if not history:
            return jsonify({
                'product_key': product_key,
                'days': days,
                'message': 'No price history found',
                'data': []
            }), 200
        
        # Calculate statistics
        all_prices = []
        for entry in history:
            if isinstance(entry.get('prices'), dict):
                all_prices.extend([p for p in entry['prices'].values() if isinstance(p, (int, float))])
        
        return jsonify({
            'product_key': product_key,
            'days': days,
            'total_records': len(history),
            'data': history,
            'statistics': {
                'min_price': round(min(all_prices), 2) if all_prices else None,
                'max_price': round(max(all_prices), 2) if all_prices else None,
                'avg_price': round(sum(all_prices) / len(all_prices), 2) if all_prices else None,
                'price_range': round(max(all_prices) - min(all_prices), 2) if all_prices else None
            }
        }), 200
        
    except Exception as e:
        return jsonify({'error': str(e)}), 500

@app.route('/api/price-prediction', methods=['POST'])
def get_price_prediction():
    """Predict future prices based on historical trends"""
    data = request.get_json()
    product_name = data.get('product_name', '').strip()
    product_key = data.get('product_key', '').strip()
    days_ahead = data.get('days_ahead', 7)
    
    if not product_name:
        return jsonify({'error': 'Product name required'}), 400
    
    if days_ahead < 1 or days_ahead > 30:
        return jsonify({'error': 'Days ahead must be between 1 and 30'}), 400
    
    try:
        prediction = predict_price_trend(product_name, product_key, days_ahead)
        
        if 'error' in prediction or prediction.get('status') == 'error':
            return jsonify(prediction), 400
        
        return jsonify(prediction), 200
        
    except Exception as e:
        return jsonify({'error': str(e)}), 500

@app.route('/api/price-insights/<product_key>', methods=['GET'])
def get_price_insights(product_key):
    """Get comprehensive price insights including prediction and history"""
    if price_history_collection is None:
        return jsonify({'error': 'Database not connected'}), 500
    
    try:
        # Get prediction
        prediction = predict_price_trend(product_key.replace('-', ' ').title(), product_key)
        
        # Get recent history (7 days)
        seven_days_ago = datetime.utcnow() - timedelta(days=7)
        recent_history = list(price_history_collection.find({
            'product_key': product_key.lower(),
            'timestamp': {'$gte': seven_days_ago}
        }).sort('timestamp', 1))
        
        for item in recent_history:
            item['_id'] = str(item['_id'])
        
        return jsonify({
            'product_key': product_key,
            'prediction': prediction,
            'recent_history': recent_history,
            'summary': {
                'status': prediction.get('status'),
                'trend': prediction.get('trend', {}).get('direction'),
                'recommendation': prediction.get('recommendation', {}).get('action'),
                'data_available': len(recent_history) > 0
            }
        }), 200
        
    except Exception as e:
        return jsonify({'error': str(e)}), 500

# ─── STATIC FILES ──────────────────────────────────────────────────────────────

@app.route('/')
def index():
    return send_from_directory('.', 'costylyzer.html')

@app.route('/dashboard')
@token_required
def dashboard(current_user):
    return send_from_directory('.', 'user_dashboard.html')

@app.route('/login')
def login_page():
    return send_from_directory('.', 'login.html')

@app.route('/signup')
def signup_page():
    return send_from_directory('.', 'signup.html')

@app.route('/<path:path>')
def serve_static(path):
    try:
        return send_from_directory('.', path)
    except:
        return send_from_directory('.', 'costylyzer.html')

# ─── ERROR HANDLERS ────────────────────────────────────────────────────────────

@app.errorhandler(404)
def not_found(error):
    return jsonify({'error': 'Not found'}), 404

@app.errorhandler(500)
def server_error(error):
    return jsonify({'error': 'Server error'}), 500

# ─── REAL-TIME PRICE CHECKER ───────────────────────────────────────────────────

def get_amazon_price(product_name):
    """Scrape Amazon India for real-time price"""
    try:
        # Amazon search URL
        search_url = f"https://www.amazon.in/s?k={product_name.replace(' ', '+')}&ref=sr_pg_1"
        
        headers = {
            'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/91.0.4472.124 Safari/537.36',
            'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,image/webp,*/*;q=0.8',
            'Accept-Language': 'en-US,en;q=0.5',
            'Accept-Encoding': 'gzip, deflate',
            'Connection': 'keep-alive',
            'Upgrade-Insecure-Requests': '1',
        }
        
        response = requests.get(search_url, headers=headers, timeout=10)
        response.raise_for_status()
        
        soup = BeautifulSoup(response.content, 'html.parser')
        
        # Find the first product result
        product_link = soup.find('a', {'class': 'a-link-normal s-no-outline'})
        if product_link:
            product_url = "https://www.amazon.in" + product_link.get('href')
            
            # Get product page
            product_response = requests.get(product_url, headers=headers, timeout=10)
            product_soup = BeautifulSoup(product_response.content, 'html.parser')
            
            # Try multiple price selectors
            price_selectors = [
                'span.a-price-whole',
                '.a-price .a-offscreen',
                '#priceblock_ourprice',
                '#priceblock_dealprice',
                '.a-color-price'
            ]
            
            for selector in price_selectors:
                price_element = product_soup.select_one(selector)
                if price_element:
                    price_text = price_element.get_text().strip()
                    # Extract numeric price
                    price_match = re.search(r'₹?([\d,]+)', price_text)
                    if price_match:
                        price = int(price_match.group(1).replace(',', ''))
                        return {
                            'price': price,
                            'url': product_url,
                            'available': True,
                            'last_updated': time.time()
                        }
        
        return {'price': None, 'url': search_url, 'available': False, 'error': 'Price not found'}
        
    except Exception as e:
        return {'price': None, 'url': f"https://www.amazon.in/s?k={product_name.replace(' ', '+')}", 'available': False, 'error': str(e)}

def get_flipkart_price(product_name):
    """Scrape Flipkart for real-time price"""
    try:
        search_url = f"https://www.flipkart.com/search?q={product_name.replace(' ', '%20')}"
        
        headers = {
            'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/91.0.4472.124 Safari/537.36',
            'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,image/webp,*/*;q=0.8',
            'Accept-Language': 'en-US,en;q=0.5',
        }
        
        response = requests.get(search_url, headers=headers, timeout=10)
        response.raise_for_status()
        
        soup = BeautifulSoup(response.content, 'html.parser')
        
        # Find product link
        product_link = soup.find('a', {'class': '_1fQZEK'})
        if not product_link:
            product_link = soup.find('a', {'class': 's1Q9rs'})
        
        if product_link:
            product_url = "https://www.flipkart.com" + product_link.get('href')
            
            # Get product page
            product_response = requests.get(product_url, headers=headers, timeout=10)
            product_soup = BeautifulSoup(product_response.content, 'html.parser')
            
            # Try multiple price selectors
            price_selectors = [
                'div._30jeq3._16Jk6d',
                'div._30jeq3',
                'div._16Jk6d'
            ]
            
            for selector in price_selectors:
                price_element = product_soup.select_one(selector)
                if price_element:
                    price_text = price_element.get_text().strip()
                    price_match = re.search(r'₹([\d,]+)', price_text)
                    if price_match:
                        price = int(price_match.group(1).replace(',', ''))
                        return {
                            'price': price,
                            'url': product_url,
                            'available': True,
                            'last_updated': time.time()
                        }
        
        return {'price': None, 'url': search_url, 'available': False, 'error': 'Price not found'}
        
    except Exception as e:
        return {'price': None, 'url': f"https://www.flipkart.com/search?q={product_name.replace(' ', '%20')}", 'available': False, 'error': str(e)}

@app.route('/api/realtime-prices', methods=['POST'])
def get_realtime_prices():
    """Get real-time prices from actual e-commerce websites"""
    data = request.get_json()
    product_name = data.get('product_name', '').strip()
    
    if not product_name:
        return jsonify({'error': 'Product name required'}), 400
    
    try:
        results = {}
        
        # Scrape prices from multiple stores concurrently (simplified sequential for now)
        print(f"🔍 Scraping real-time prices for: {product_name}")
        
        # Amazon
        print("📦 Checking Amazon...")
        amazon_result = get_amazon_price(product_name)
        results['amazon'] = amazon_result
        
        # Add small delay to be respectful to websites
        time.sleep(random.uniform(1, 2))
        
        # Flipkart
        print("📱 Checking Flipkart...")
        flipkart_result = get_flipkart_price(product_name)
        results['flipkart'] = flipkart_result
        
        # Calculate statistics
        valid_prices = [r['price'] for r in results.values() if r.get('price') and r.get('available')]
        
        if valid_prices:
            min_price = min(valid_prices)
            max_price = max(valid_prices)
            avg_price = sum(valid_prices) / len(valid_prices)
            price_range = max_price - min_price
            
            # Find best deal
            best_store = None
            for store, data in results.items():
                if data.get('price') == min_price and data.get('available'):
                    best_store = store
                    break
            
            return jsonify({
                'product_name': product_name,
                'timestamp': time.time(),
                'prices': results,
                'statistics': {
                    'min_price': min_price,
                    'max_price': max_price,
                    'avg_price': round(avg_price),
                    'price_range': price_range,
                    'best_store': best_store,
                    'stores_checked': len([r for r in results.values() if r.get('available')]),
                    'total_stores': len(results)
                },
                'message': f"Found prices from {len(valid_prices)} store(s). Best deal: ₹{min_price:,} at {best_store.title()}"
            }), 200
        else:
            return jsonify({
                'product_name': product_name,
                'timestamp': time.time(),
                'prices': results,
                'statistics': {
                    'min_price': None,
                    'max_price': None,
                    'avg_price': None,
                    'price_range': None,
                    'best_store': None,
                    'stores_checked': 0,
                    'total_stores': len(results)
                },
                'message': 'No prices found. Try different product name or check manually.'
            }), 200
            
    except Exception as e:
        return jsonify({'error': f'Scraping failed: {str(e)}'}), 500

# ─── MAIN ──────────────────────────────────────────────────────────────────────

if __name__ == '__main__':
    print("🚀 Starting Costylyzer API Server...")
    print(f"📡 http://localhost:5000")
    print(f"🗄️  MongoDB: {'✅ Connected' if db is not None else '❌ Not Connected'}")
    app.run(debug=True, host='0.0.0.0', port=5000, use_reloader=False)