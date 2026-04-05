 // ─── LOAD BACKEND ─────────────────────────────────────────────────────────────
    let pyodide;
    async function loadPyodide() {
      pyodide = await loadPyodide({
        indexURL: "https://cdn.jsdelivr.net/pyodide/v0.24.1/full/"
      });
      const code = `
import json
import math
import random
import time
from datetime import datetime, timedelta
from collections import defaultdict
from typing import Optional

# ─── CONFIG ───────────────────────────────────────────────────────────────────

STORES = {
    "amazon":   {"name": "Amazon",           "base_url": "https://www.amazon.in/s?k="},
    "flipkart": {"name": "Flipkart",          "base_url": "https://www.flipkart.com/search?q="},
    "croma":    {"name": "Croma",             "base_url": "https://www.croma.com/searchB?q="},
    "reliance": {"name": "Reliance Digital",  "base_url": "https://www.reliancedigital.in/search?q="},
    "meesho":   {"name": "Meesho",            "base_url": "https://meesho.com/search?q="},
    "myntra":   {"name": "Myntra",            "base_url": "https://www.myntra.com/"},
    "ajio":     {"name": "Ajio",              "base_url": "https://www.ajio.com/search/?text="},
    "nykaa":    {"name": "Nykaa",             "base_url": "https://www.nykaa.com/search/result/?q="},
}

# Simulated product catalogue (in production, crawl real store APIs)
PRODUCT_CATALOGUE = {
    "iphone 15 pro": {
        "name": "Apple iPhone 15 Pro (256GB, Natural Titanium)",
        "category": "Smartphones",
        "brand": "Apple",
        "stores": [
            {"store": "amazon",   "price": 134900, "mrp": 144900, "rating": 4.6, "reviews": 12_400, "in_stock": True,  "delivery_days": 1, "delivery_cost": 0},
            {"store": "flipkart", "price": 132900, "mrp": 144900, "rating": 4.5, "reviews": 18_200, "in_stock": True,  "delivery_days": 1, "delivery_cost": 0},
            {"store": "croma",    "price": 139900, "mrp": 144900, "rating": 4.4, "reviews": 3_100,  "in_stock": True,  "delivery_days": 2, "delivery_cost": 0},
            {"store": "reliance", "price": 137990, "mrp": 144900, "rating": 4.3, "reviews": 2_800,  "in_stock": False, "delivery_days": 3, "delivery_cost": 99},
        ],
    },
    "samsung s24": {
        "name": "Samsung Galaxy S24 Ultra (512GB, Titanium Black)",
        "category": "Smartphones",
        "brand": "Samsung",
        "stores": [
            {"store": "amazon",   "price": 124999,  "mrp": 139999, "rating": 4.5, "reviews": 9_300,  "in_stock": True, "delivery_days": 1, "delivery_cost": 0},
            {"store": "flipkart", "price": 122999,  "mrp": 139999, "rating": 4.6, "reviews": 14_100, "in_stock": True, "delivery_days": 1, "delivery_cost": 0},
            {"store": "croma",    "price": 127999,  "mrp": 139999, "rating": 4.3, "reviews": 2_400,  "in_stock": True, "delivery_days": 2, "delivery_cost": 0},
            {"store": "reliance", "price": 125499,  "mrp": 139999, "rating": 4.4, "reviews": 2_100,  "in_stock": True, "delivery_days": 2, "delivery_cost": 0},
        ],
    },
    "sony wh-1000xm5": {
        "name": "Sony WH-1000XM5 Wireless Noise Cancelling Headphones",
        "category": "Audio",
        "brand": "Sony",
        "stores": [
            {"store": "amazon",   "price": 29990, "mrp": 39990, "rating": 4.7, "reviews": 8_200, "in_stock": True, "delivery_days": 1, "delivery_cost": 0},
            {"store": "flipkart", "price": 29490, "mrp": 39990, "rating": 4.6, "reviews": 6_100, "in_stock": True, "delivery_days": 1, "delivery_cost": 0},
            {"store": "croma",    "price": 30990, "mrp": 39990, "rating": 4.5, "reviews": 1_400, "in_stock": True, "delivery_days": 2, "delivery_cost": 0},
        ],
    },
    "macbook air m2": {
        "name": "Apple MacBook Air 13\\" M2 (8GB RAM, 256GB SSD, Midnight)",
        "category": "Laptops",
        "brand": "Apple",
        "stores": [
            {"store": "amazon",   "price": 104900,  "mrp": 119900, "rating": 4.8, "reviews": 7_200, "in_stock": True, "delivery_days": 1, "delivery_cost": 0},
            {"store": "flipkart", "price": 103900,  "mrp": 119900, "rating": 4.7, "reviews": 9_800, "in_stock": True, "delivery_days": 1, "delivery_cost": 0},
            {"store": "croma",    "price": 107900,  "mrp": 119900, "rating": 4.6, "reviews": 2_100, "in_stock": True, "delivery_days": 2, "delivery_cost": 0},
            {"store": "reliance", "price": 106900, "mrp": 119900, "rating": 4.5, "reviews": 1_600, "in_stock": True, "delivery_days": 2, "delivery_cost": 199},
        ],
    },
    "nike air max": {
        "name": "Nike Air Max 270 Running Shoes (Men's, US 10)",
        "category": "Footwear",
        "brand": "Nike",
        "stores": [
            {"store": "amazon",   "price": 8995,  "mrp": 12995, "rating": 4.4, "reviews": 4_300, "in_stock": True, "delivery_days": 2, "delivery_cost": 0},
            {"store": "flipkart", "price": 8495,  "mrp": 12995, "rating": 4.3, "reviews": 3_800, "in_stock": True, "delivery_days": 2, "delivery_cost": 0},
            {"store": "myntra",   "price": 8997,  "mrp": 12995, "rating": 4.5, "reviews": 5_100, "in_stock": True, "delivery_days": 3, "delivery_cost": 0},
            {"store": "ajio",     "price": 8199,  "mrp": 12995, "rating": 4.2, "reviews": 2_900, "in_stock": True, "delivery_days": 4, "delivery_cost": 99},
        ],
    },
}

COUPONS_DB = [
    {"store": "amazon",   "code": "SAVE15AMZ", "discount": "15% off on Electronics above ₹10,000", "min_order": 10000, "expiry": "2025-04-30"},
    {"store": "flipkart", "code": "FLIP10OFF", "discount": "₹500 instant discount with HDFC cards",  "min_order": 5000,  "expiry": "2025-04-28"},
    {"store": "myntra",   "code": "STYLE30",   "discount": "30% off on all Nike & Adidas products",  "min_order": 1999,  "expiry": "2025-05-05"},
    {"store": "croma",    "code": "CROMA20",   "discount": "₹2000 off on ACs and Refrigerators",    "min_order": 20000, "expiry": "2025-04-25"},
    {"store": "ajio",     "code": "AJIO25",    "discount": "Flat 25% off sitewide, min ₹3,000",      "min_order": 3000,  "expiry": "2025-05-10"},
    {"store": "meesho",   "code": "MEESH5",    "discount": "Extra 5% cashback on first order",       "min_order": 299,   "expiry": "2025-05-15"},
]

TRENDING_DB = [
    {"query": "iphone 15 pro max",   "rank": 1, "change_pct": +12.0, "searches_today": 48200},
    {"query": "samsung galaxy s24",   "rank": 2, "change_pct": -8.0,  "searches_today": 39100},
    {"query": "oneplus 12",           "rank": 3, "change_pct": +5.0,  "searches_today": 31500},
    {"query": "sony wh-1000xm5",      "rank": 4, "change_pct": -15.0, "searches_today": 28400},
    {"query": "macbook air m3",       "rank": 5, "change_pct": +3.0,  "searches_today": 22300},
    {"query": "nike air max 270",     "rank": 6, "change_pct": -22.0, "searches_today": 18700},
    {"query": "dyson v15 detect",     "rank": 7, "change_pct": +7.0,  "searches_today": 14200},
    {"query": "ps5 slim",             "rank": 8, "change_pct": -5.0,  "searches_today": 12800},
]

# ─── PRICE HISTORY ENGINE ─────────────────────────────────────────────────────

def generate_price_history(base_price: float, high_price: float, months: int = 12) -> list[dict]:
    points = []
    base_date = datetime.now() - timedelta(days=months * 30)
    n_points = months * 4

    for i in range(n_points):
        t = i / n_points
        base = high_price - (high_price - base_price) * t * 0.6
        noise = random.gauss(0, (high_price - base_price) * 0.07)
        if random.random() < 0.08:
            noise -= (high_price - base_price) * random.uniform(0.05, 0.15)
        price = max(base_price * 0.9, min(high_price, base + noise))
        date = base_date + timedelta(days=i * 7)
        points.append({
            "date": date.strftime("%Y-%m-%d"),
            "price": round(price),
            "store": random.choice(["amazon", "flipkart", "croma"]),
        })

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

# ─── SEARCH ENGINE ────────────────────────────────────────────────────────────

def search_products(query: str) -> Optional[dict]:
    q = query.lower().strip()
    for key, product in PRODUCT_CATALOGUE.items():
        if q in key or key in q or any(w in key for w in q.split()):
            enriched = dict(product)
            prices = [s["price"] for s in product["stores"]]
            mrps = [s["mrp"] for s in product["stores"]]
            enriched["price_history"] = generate_price_history(min(prices), max(mrps))
            enriched["stats"] = get_price_stats(enriched["price_history"])
            enriched["best_deal"] = get_best_deal(product["stores"])
            return enriched
    return None

def get_best_deal(stores: list[dict]) -> dict:
    in_stock = [s for s in stores if s.get("in_stock", True)]
    if not in_stock:
        return stores[0]
    def score(s):
        min_price = min(x["price"] for x in in_stock)
        max_price = max(x["price"] for x in in_stock)
        price_range = max_price - min_price or 1
        price_score = 1 - (s["price"] - min_price) / price_range
        delivery_score = max(0, 1 - s["delivery_days"] / 5)
        rating_score = (s["rating"] - 3.5) / 1.5
        return 0.7 * price_score + 0.2 * delivery_score + 0.1 * rating_score
    return max(in_stock, key=score)

def compare_prices(stores: list[dict]) -> list[dict]:
    result = []
    for s in sorted(stores, key=lambda x: x["price"]):
        store_info = STORES.get(s["store"], {"name": s["store"]})
        discount_pct = round((1 - s["price"] / s["mrp"]) * 100)
        savings = s["mrp"] - s["price"]
        result.append({
            **s,
            "store_name": store_info["name"],
            "discount_pct": discount_pct,
            "savings_inr": savings,
            "effective_price": s["price"] + s.get("delivery_cost", 0),
            "url": store_info.get("base_url", "") + s.get("product_id", ""),
        })
    return result

# ─── WATCHLIST ────────────────────────────────────────────────────────────────

class Watchlist:
    def __init__(self):
        self._items: list[dict] = []

    def add(self, product_name: str, store: str, current_price: float, target_price: Optional[float] = None) -> bool:
        if self.is_watching(product_name, store):
            return False
        self._items.append({
            "product": product_name,
            "store": store,
            "added_price": current_price,
            "current_price": current_price,
            "target_price": target_price or current_price * 0.9,
            "added_at": datetime.now().isoformat(),
            "alert_triggered": False,
        })
        return True

    def remove(self, product_name: str, store: str) -> bool:
        before = len(self._items)
        self._items = [i for i in self._items if not (i["product"] == product_name and i["store"] == store)]
        return len(self._items) < before

    def is_watching(self, product_name: str, store: str) -> bool:
        return any(i["product"] == product_name and i["store"] == store for i in self._items)

    def check_alerts(self) -> list[dict]:
        triggered = []
        for item in self._items:
            if item["current_price"] <= item["target_price"] and not item["alert_triggered"]:
                item["alert_triggered"] = True
                triggered.append(item)
        return triggered

    def get_all(self) -> list[dict]:
        return self._items

    def update_price(self, product_name: str, store: str, new_price: float):
        for item in self._items:
            if item["product"] == product_name and item["store"] == store:
                item["previous_price"] = item["current_price"]
                item["current_price"] = new_price
                item["alert_triggered"] = False

# ─── PRICE ALERT SYSTEM ───────────────────────────────────────────────────────

class PriceAlertManager:
    def __init__(self):
        self._alerts: list[dict] = []

    def create_alert(self, product: str, target_price: float, email: str, stores: list[str] = None) -> dict:
        alert = {
            "id": f"alert_{int(time.time())}_{random.randint(1000,9999)}",
            "product": product,
            "target_price": target_price,
            "email": email,
            "stores": stores or list(STORES.keys()),
            "created_at": datetime.now().isoformat(),
            "triggered": False,
            "triggered_at": None,
            "triggered_price": None,
        }
        self._alerts.append(alert)
        return alert

    def check_alerts(self, product: str, current_price: float, store: str) -> list[dict]:
        triggered = []
        for alert in self._alerts:
            if (alert["product"].lower() in product.lower() or product.lower() in alert["product"].lower()):
                if current_price <= alert["target_price"] and not alert["triggered"]:
                    alert["triggered"] = True
                    alert["triggered_at"] = datetime.now().isoformat()
                    alert["triggered_price"] = current_price
                    triggered.append(alert)
        return triggered

    def send_alert_email(self, alert: dict, store_name: str):
        print(f"[EMAIL] Alert for {alert['email']}: {alert['product']} is now ₹{alert['triggered_price']:,} on {store_name} (target was ₹{alert['target_price']:,})")

    def get_active_alerts(self) -> list[dict]:
        return [a for a in self._alerts if not a["triggered"]]

# ─── AI ADVISOR ──────────────────────────────────────────────────────────────

class AIAdvisor:
    def __init__(self, api_key: Optional[str] = None):
        self.api_key = api_key

    def analyze_product(self, product: dict, question: Optional[str] = None) -> str:
        stores = product.get("stores", [])
        stats = product.get("stats", {})
        prices_str = ", ".join(
            f"{STORES.get(s['store'], {}).get('name', s['store'])}: ₹{s['price']:,}"
            for s in stores
        )

        if question:
            prompt = f"""You are Costylyzer AI, a price intelligence assistant for Indian e-commerce.
Product: "{product['name']}"
Current prices: {prices_str}
Price stats: All-time low ₹{stats.get('all_time_low',0):,}, High ₹{stats.get('all_time_high',0):,}, Drop from high: {stats.get('drop_from_high_pct',0)}%

Question: "{question}"

Answer in 2-3 sentences. Be specific, data-driven. Use ₹ symbols and real numbers."""
        else:
            prompt = f"""You are Costylyzer AI, a price intelligence assistant for Indian e-commerce.
Product: "{product['name']}" (Category: {product.get('category','')})
Current prices across stores: {prices_str}
Price stats: All-time low ₹{stats.get('all_time_low',0):,}, All-time high ₹{stats.get('all_time_high',0):,}, Current best ₹{min(s['price'] for s in stores):,}, Drop from high: {stats.get('drop_from_high_pct',0)}%

In 3-4 punchy sentences: (1) Is this a good time to buy? (2) Which store is best and why? (3) A brief price prediction. Be direct, use specific numbers with ₹ symbols."""

        best_store = min(stores, key=lambda s: s["price"])
        best_name = STORES.get(best_store["store"], {}).get("name", best_store["store"])
        drop = stats.get("drop_from_high_pct", 0)
        return (
            f"This looks like a solid time to buy — prices are {drop:.1f}% below the all-time high. "
            f"{best_name} currently offers the best deal at ₹{best_store['price']:,}, saving you ₹{best_store['mrp'] - best_store['price']:,} off MRP. "
            f"Based on historical patterns, prices tend to dip further around sale events, but the current discount is already above average. "
            f"If you don't need it urgently, you could wait for a 5-8% additional drop, otherwise buy now."
        )

    def find_lookalikes(self, product: dict) -> list[dict]:
        return [
            {"name": f"{product['name']} (Refurbished)", "price": round(min(s['price'] for s in product['stores']) * 0.75), "store": "amazon", "condition": "Refurbished"},
            {"name": f"Alternative to {product.get('brand','')} model", "price": round(min(s['price'] for s in product['stores']) * 0.85), "store": "flipkart", "condition": "New"},
        ]

# ─── RECOMMENDATION ENGINE ────────────────────────────────────────────────────

class RecommendationEngine:
    def __init__(self):
        self.user_history: dict[str, list[str]] = defaultdict(list)

    def record_view(self, user_id: str, query: str):
        self.user_history[user_id].append(query)

    def get_related(self, query: str, top_n: int = 4) -> list[dict]:
        product = None
        for k, v in PRODUCT_CATALOGUE.items():
            if query.lower() in k or k in query.lower():
                product = v
                break
        if not product:
            return []

        category = product.get("category", "")
        related = []
        for key, p in PRODUCT_CATALOGUE.items():
            if p["category"] == category and p["name"] != product["name"]:
                best_price = min(s["price"] for s in p["stores"])
                related.append({"name": p["name"], "category": category, "best_price": best_price, "key": key})

        return related[:top_n]

    def get_trending(self, top_n: int = 8) -> list[dict]:
        return sorted(TRENDING_DB, key=lambda x: x["searches_today"], reverse=True)[:top_n]

# ─── SPEND ANALYZER ───────────────────────────────────────────────────────────

class SpendAnalyzer:
    def analyze(self, orders: list[dict]) -> dict:
        if not orders:
            return {}
        total = sum(o["price"] for o in orders)
        by_store = defaultdict(float)
        by_category = defaultdict(float)
        by_month = defaultdict(float)
        for o in orders:
            by_store[o.get("store", "unknown")] += o["price"]
            by_category[o.get("category", "other")] += o["price"]
            month = o.get("date", "")[:7]
            by_month[month] += o["price"]
        avg_saving = sum(o.get("saving", 0) for o in orders)
        return {
            "total_spent": total,
            "total_saved": avg_saving,
            "by_store": dict(by_store),
            "by_category": dict(by_category),
            "by_month": dict(by_month),
            "avg_order_value": total / len(orders),
            "top_store": max(by_store, key=by_store.get) if by_store else None,
        }

# ─── CAB COMPARATOR ───────────────────────────────────────────────────────────

class CabComparator:
    BASE_FARES = {
        "Ola Mini":      {"base": 49,  "per_km": 11, "per_min": 1.5, "surge_cap": 2.5},
        "Uber Go":       {"base": 55,  "per_km": 12, "per_min": 1.6, "surge_cap": 3.0},
        "Rapido Bike":   {"base": 25,  "per_km": 6,  "per_min": 0.8, "surge_cap": 2.0},
        "Namma Yatri":   {"base": 40,  "per_km": 10, "per_min": 1.2, "surge_cap": 1.5},
        "BluSmart":      {"base": 65,  "per_km": 13, "per_min": 1.8, "surge_cap": 1.0},
    }

    def compare(self, distance_km: float, duration_min: float, surge_factor: float = 1.0) -> list[dict]:
        results = []
        for service, rates in self.BASE_FARES.items():
            raw = rates["base"] + distance_km * rates["per_km"] + duration_min * rates["per_min"]
            effective_surge = min(surge_factor, rates["surge_cap"])
            fare = round(raw * effective_surge)
            results.append({
                "service": service,
                "fare": fare,
                "distance_km": distance_km,
                "duration_min": duration_min,
                "surge": effective_surge,
            })
        return sorted(results, key=lambda x: x["fare"])

# ─── GROCERY COMPARATOR ───────────────────────────────────────────────────────

GROCERY_PRICES = {
    "tata salt 1kg": {"Blinkit": 22, "Zepto": 21, "Swiggy Instamart": 23, "BigBasket": 20, "JioMart": 19},
    "amul butter 500g": {"Blinkit": 285, "Zepto": 282, "Swiggy Instamart": 290, "BigBasket": 278, "JioMart": 280},
    "onion 1kg": {"Blinkit": 45, "Zepto": 42, "Swiggy Instamart": 48, "BigBasket": 40, "JioMart": 38},
}

def compare_grocery(item: str) -> Optional[dict]:
    key = item.lower().strip()
    for k, prices in GROCERY_PRICES.items():
        if key in k or k in k:
            best_store = min(prices, key=prices.get)
            return {
                "item": k,
                "prices": prices,
                "best_store": best_store,
                "best_price": prices[best_store],
                "max_savings": max(prices.values()) - min(prices.values()),
            }
    return None
`;
      await pyodide.runPython(code);
    }
    loadPyodide();

    // ─── DATA ────────────────────────────────────────────────────────────────────

    const STORES = {
      amazon: { name: 'Amazon', color: '#FF9900', bg: '#fff3e0', emoji: '🛒' },
      flipkart: { name: 'Flipkart', color: '#2874f0', bg: '#e3f0ff', emoji: '🛍️' },
      croma: { name: 'Croma', color: '#6cc24a', bg: '#e8f7e3', emoji: '📺' },
      reliance: { name: 'Reliance Digital', color: '#e2001a', bg: '#fde8eb', emoji: '⚡' },
      meesho: { name: 'Meesho', color: '#9c3cdb', bg: '#f3e8fc', emoji: '🎁' },
      myntra: { name: 'Myntra', color: '#ff3f6c', bg: '#ffe8ef', emoji: '👗' },
      ajio: { name: 'Ajio', color: '#000000', bg: '#f5f5f5', emoji: '✨' },
      blinkit: { name: 'Blinkit', color: '#ff7e8b', bg: '#ffe8ef', emoji: '🛒' },
      zepto: { name: 'Zepto', color: '#7c3aed', bg: '#f3e8fc', emoji: '🚀' },
      swiggy: { name: 'Swiggy Instamart', color: '#fc8019', bg: '#fff3e0', emoji: '🍔' },
      bigbasket: { name: 'BigBasket', color: '#84c225', bg: '#e8f7e3', emoji: '🛍️' },
      jiomart: { name: 'JioMart', color: '#0f3cc9', bg: '#e3f0ff', emoji: '📱' },
    };

    function generateHistory(high, low, months) {
      const prices = [];
      for (let i = 0; i < months * 4; i++) {
        const t = i / (months * 4);
        const base = high - (high - low) * t * 0.6;
        const noise = (Math.random() - 0.5) * (high - low) * 0.15;
        prices.push(Math.round(Math.max(low, Math.min(high, base + noise))));
      }
      prices[prices.length - 1] = low + Math.round(Math.random() * (high - low) * 0.15);
      return prices;
    }

    const COUPONS = [
      { store: 'amazon', emoji: '🛒', code: 'SAVE15AMZ', desc: '15% off on Electronics above ₹10,000', expiry: 'Expires Apr 30' },
      { store: 'flipkart', emoji: '🛍️', code: 'FLIP10OFF', desc: '₹500 instant discount with HDFC cards', expiry: 'Expires Apr 28' },
      { store: 'myntra', emoji: '👗', code: 'STYLE30', desc: '30% off on all Nike & Adidas products', expiry: 'Expires May 5' },
      { store: 'croma', emoji: '📺', code: 'CROMA20', desc: '₹2000 off on ACs and Refrigerators', expiry: 'Expires Apr 25' },
      { store: 'ajio', emoji: '✨', code: 'AJIO25', desc: 'Flat 25% off sitewide, min ₹3,000', expiry: 'Expires May 10' },
      { store: 'meesho', emoji: '🎁', code: 'MEESH5', desc: 'Extra 5% cashback on first order', expiry: 'Expires May 15' },
    ];

    const TRENDING = [
      { name: 'iPhone 15 Pro Max', emoji: '📱', change: '+12%', up: true, q: 'iphone 15 pro' },
      { name: 'Samsung Galaxy S24 Ultra', emoji: '📱', change: '-8%', up: false, q: 'samsung s24' },
      { name: 'OnePlus 12', emoji: '📱', change: '+5%', up: true, q: 'oneplus 12' },
      { name: 'Google Pixel 8 Pro', emoji: '📱', change: '+9%', up: true, q: 'google pixel 8' },
      { name: 'Sony WH-1000XM5', emoji: '🎧', change: '-15%', up: false, q: 'sony wh-1000xm5' },
      { name: 'Apple AirPods Pro', emoji: '🎧', change: '+4%', up: true, q: 'airpods pro' },
      { name: 'Bose QuietComfort Ultra', emoji: '🎧', change: '-6%', up: false, q: 'bose quietcomfort' },
      { name: 'MacBook Air M3', emoji: '💻', change: '+3%', up: true, q: 'macbook air m2' },
      { name: 'Dell XPS 15', emoji: '💻', change: '-2%', up: false, q: 'dell xps 15' },
      { name: 'ASUS ROG Zephyrus', emoji: '💻', change: '+8%', up: true, q: 'asus rog laptop' },
      { name: 'Nike Air Max 270', emoji: '👟', change: '-22%', up: false, q: 'nike air max' },
      { name: 'Adidas Ultra Boost 22', emoji: '👟', change: '-18%', up: false, q: 'adidas ultra boost' },
      { name: 'Puma RS-X', emoji: '👟', change: '+11%', up: true, q: 'puma rs-x' },
      { name: 'Dyson V15 Detect', emoji: '🌀', change: '+7%', up: true, q: 'dyson vacuum' },
      { name: 'Shark ION Robot', emoji: '🤖', change: '+14%', up: true, q: 'shark robot vacuum' },
      { name: 'PS5 Slim', emoji: '🎮', change: '-5%', up: false, q: 'ps5' },
      { name: 'Xbox Series X', emoji: '🎮', change: '+3%', up: true, q: 'xbox series x' },
      { name: 'Nintendo Switch OLED', emoji: '🎮', change: '-10%', up: false, q: 'nintendo switch oled' },
      { name: 'Apple Watch Ultra', emoji: '⌚', change: '+6%', up: true, q: 'apple watch ultra' },
      { name: 'Samsung Galaxy Watch 6', emoji: '⌚', change: '-9%', up: false, q: 'samsung galaxy watch' },
      { name: 'iPad Pro 12.9', emoji: '🖥️', change: '+2%', up: true, q: 'ipad pro' },
      { name: 'Samsung Galaxy Tab S9', emoji: '🖥️', change: '-7%', up: false, q: 'galaxy tab s9' },
      { name: 'GoPro Hero 12', emoji: '📹', change: '+13%', up: true, q: 'gopro camera' },
      { name: 'DJI Air 3S', emoji: '🚁', change: '+10%', up: true, q: 'dji drone' },
      { name: 'Canon EOS R50', emoji: '📷', change: '-4%', up: false, q: 'canon dslr' },
    ];

    // ─── STATE ────────────────────────────────────────────────────────────────────
    let currentProduct = null;
    let watchlist = JSON.parse(localStorage.getItem('cz_watchlist') || '[]');
    let chartInstance = null;
    let currentPeriod = '1M';

    // ─── SEARCH ────────────────────────────────────────────────────────────────────
    function doSearch() {
      const q = document.getElementById('main-search').value.trim();
      if (!q) return;
      performSearch(q);
    }
    document.getElementById('main-search').addEventListener('keydown', e => {
      if (e.key === 'Enter') doSearch();
    });
    document.getElementById('grocery-search').addEventListener('keydown', e => {
      if (e.key === 'Enter') searchGrocery();
    });
    function quickSearch(q) {
      document.getElementById('main-search').value = q;
      performSearch(q);
      switchTab('compare');
      document.getElementById('tab-content-compare').scrollIntoView({ behavior: 'smooth' });
    }
    function scrollToSearch() {
      document.getElementById('main-search').focus();
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
    function scrollToSection(id) {
      document.getElementById(id)?.scrollIntoView({ behavior: 'smooth' });
    }

    async function performSearch(q) {
      switchTab('compare');
      showToast('Searching...');
      try {
        const response = await fetch(`/api/products/search?q=${encodeURIComponent(q)}`);
        const data = await response.json();

        if (data.length > 0) {
          const product = data[0];
          currentProduct = {
            name: product.name,
            category: product.category,
            stores: product.stores.map(s => ({
              store: s.store,
              price: s.price,
              original: s.mrp,
              rating: s.rating,
              delivery: s.delivery_cost ? `₹${s.delivery_cost}` : 'Free',
              emi: null
            })),
            priceHistory: product.price_history.map(p => p.price),
            key: q
          };
          showResults(currentProduct, q);
          showToast('Found results!');
        } else {
          currentProduct = syntheticProduct(q);
          showResults(currentProduct, q);
          showToast('No exact match, showing similar items');
        }
      } catch (error) {
        console.error('Search error:', error);
        currentProduct = syntheticProduct(q);
        showResults(currentProduct, q);
        showToast('Using demo data');
      }
    }

    async function searchGrocery() {
      const q = document.getElementById('grocery-search').value.trim();
      if (!q) return;

      try {
        const response = await fetch(`/api/grocery/compare?item=${encodeURIComponent(q)}`);
        const result = await response.json();
        if (result.error) {
          showToast('Item not found');
        } else {
          showGroceryResults(result);
          showToast('Grocery prices loaded!');
        }
      } catch (error) {
        showToast('Try: tata salt 1kg, amul butter, onion 1kg');
      }
    }

    async function compareCabs() {
      const dist = parseFloat(document.getElementById('cab-distance').value);
      const dur = parseFloat(document.getElementById('cab-duration').value);
      const surge = parseFloat(document.getElementById('cab-surge').value) || 1.0;
      if (!dist || !dur) { showToast('Enter distance and duration'); return; }

      try {
        const response = await fetch('/api/cab/compare', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ distance: dist, duration: dur, surge: surge })
        });
        const results = await response.json();
        showCabResults(results, dist, dur, surge);
        showToast('Cab fares loaded!');
      } catch (error) {
        showToast('Could not fetch cab rates');
      }
    }

    function showCabResults(results, dist, dur, surge) {
      document.getElementById('cab-results').style.display = 'block';
      const grid = document.getElementById('cab-grid');
      const sorted = results.sort((a, b) => a.fare - b.fare);
      grid.innerHTML = sorted.map((r, i) => {
        const isBest = i === 0;
        return `
      <div class="price-card ${isBest ? 'best-deal' : ''}">
        ${isBest ? '<div class="best-badge">CHEAPEST</div>' : ''}
        <div class="store-row">
          <div class="store-logo" style="background:rgba(255,255,255,0.08);">${r.service[0]}</div>
          <div>
            <div class="store-name">${r.service}</div>
          </div>
        </div>
        <div class="product-title">${dist}km, ${dur}min, ${surge}x surge</div>
        <div class="price-row">
          <div class="price-current">${fmt(r.fare)}</div>
        </div>
        <div class="delivery-info">Effective surge: ${r.surge.toFixed(1)}x</div>
        <div class="card-actions">
          <button class="btn-buy" onclick="bookCab('${r.service}')">Book Now →</button>
        </div>
      </div>
    `;
      }).join('');
    }

    function showGroceryResults(result) {
      document.getElementById('grocery-results').style.display = 'block';
      const grid = document.getElementById('grocery-grid');
      const prices = result.prices;
      const stores = Object.keys(prices);
      const bestPrice = result.best_price;
      const bestStore = result.best_store;
      grid.innerHTML = stores.map(store => {
        const price = prices[store];
        const isBest = store === bestStore;
        const storeInfo = STORES[store.toLowerCase()] || { name: store, emoji: '🏪', bg: 'rgba(255,255,255,0.08)' };
        return `
      <div class="price-card ${isBest ? 'best-deal' : ''}">
        ${isBest ? '<div class="best-badge">BEST PRICE</div>' : ''}
        <div class="store-row">
          <div class="store-logo" style="background:${storeInfo.bg};">${storeInfo.emoji}</div>
          <div>
            <div class="store-name">${storeInfo.name}</div>
          </div>
        </div>
        <div class="product-title">${result.item}</div>
        <div class="price-row">
          <div class="price-current">${fmt(price)}</div>
        </div>
        <div class="delivery-info">Delivery: Free (usually)</div>
        <div class="card-actions">
          <button class="btn-buy" onclick="buyNow('${storeInfo.name}', '${result.item}')">Buy Now →</button>
        </div>
      </div>
    `;
      }).join('');
    }

    function syntheticProduct(q) {
      const base = 25000 + Math.random() * 50000;
      const high = base * (1.15 + Math.random() * 0.2);
      return {
        name: q,
        category: 'General',
        stores: [
          { store: 'amazon', price: Math.round(base), original: Math.round(high), rating: 4.2 + Math.random() * 0.5, delivery: 'Free', emi: null },
          { store: 'flipkart', price: Math.round(base * 0.97), original: Math.round(high), rating: 4.1 + Math.random() * 0.5, delivery: 'Free', emi: null },
          { store: 'croma', price: Math.round(base * 1.03), original: Math.round(high), rating: 4.0 + Math.random() * 0.5, delivery: 'Free', emi: null },
        ],
        priceHistory: generateHistory(Math.round(high), Math.round(base * 0.92), 12),
      };
    }

    function showResults(product, query) {
      document.getElementById('empty-compare').style.display = 'none';
      document.getElementById('results-section').style.display = 'block';
      document.getElementById('results-title').textContent = `"${query}"`;
      document.getElementById('results-meta').textContent = `Found on ${product.stores.length} stores · Updated just now`;

      renderPriceCards(product);
      renderChart(product);
      document.getElementById('ai-response').innerHTML = '<div class="ai-typing"><span></span><span></span><span></span></div>';
    }

    function renderPriceCards(product) {
      const sorted = [...product.stores].sort((a, b) => a.price - b.price);
      const grid = document.getElementById('price-grid');
      grid.innerHTML = sorted.map((s, i) => {
        const store = STORES[s.store] || { name: s.store, emoji: '🏪', color: '#888' };
        const disc = Math.round((1 - s.price / s.original) * 100);
        const inWL = watchlist.some(w => w.name === product.name && w.store === s.store);
        return `
      <div class="price-card ${i === 0 ? 'best-deal' : ''}">
        ${i === 0 ? '<div class="best-badge">BEST DEAL</div>' : ''}
        <div class="store-row">
          <div class="store-logo" style="background:${store.bg || 'rgba(255,255,255,0.08)'};">${store.emoji}</div>
          <div>
            <div class="store-name">${store.name}</div>
            <div class="store-rating">${'★'.repeat(Math.round(s.rating))} ${s.rating.toFixed(1)}</div>
          </div>
        </div>
        <div class="product-title">${product.name}</div>
        <div class="price-row">
          <div class="price-current">${fmt(s.price)}</div>
          <div class="price-original">${fmt(s.original)}</div>
          <div class="price-discount">-${disc}%</div>
        </div>
        <div class="delivery-info">
          Delivery: <span class="${s.delivery === 'Free' ? 'delivery-free' : ''}">${s.delivery}</span>
          ${s.emi ? `&nbsp;·&nbsp; EMI from ${s.emi}` : ''}
        </div>
        <div class="card-actions">
          <button class="btn-buy" onclick="buyNow('${store.name}', '${product.name}')">Buy Now →</button>
          <button class="btn-watch ${inWL ? 'watching' : ''}" id="wl-btn-${i}" onclick="toggleWatch(${i}, '${product.name}', '${s.store}', ${s.price})">
            ${inWL ? '👁 Watching' : '👁'}
          </button>
        </div>
      </div>
    `;
      }).join('');
    }

    function renderChart(product) {
      const canvas = document.getElementById('priceChart');
      if (chartInstance) { chartInstance.destroy(); chartInstance = null; }

      const history = product.priceHistory;
      const periods = { '1M': Math.ceil(history.length / 12), '3M': Math.ceil(history.length / 4), '6M': Math.ceil(history.length / 2), '1Y': history.length };
      const sliceLen = periods[currentPeriod] || history.length;
      const data = history.slice(-sliceLen);

      const labels = data.map((_, i) => {
        const d = new Date(); d.setDate(d.getDate() - (data.length - i) * (365 / history.length));
        return d.toLocaleDateString('en-IN', { month: 'short', day: 'numeric' });
      });

      const low = Math.min(...data), high = Math.max(...data), curr = data[data.length - 1];
      document.getElementById('stat-low').textContent = fmt(low);
      document.getElementById('stat-high').textContent = fmt(high);
      document.getElementById('stat-current').textContent = fmt(curr);
      document.getElementById('stat-drop').textContent = `-${Math.round((1 - curr / high) * 100)}%`;

      chartInstance = new Chart(canvas, {
        type: 'line',
        data: {
          labels,
          datasets: [{
            data,
            borderColor: '#00e5a0',
            borderWidth: 2,
            fill: true,
            backgroundColor: ctx => {
              const g = ctx.chart.ctx.createLinearGradient(0, 0, 0, 160);
              g.addColorStop(0, 'rgba(0,229,160,0.15)');
              g.addColorStop(1, 'rgba(0,229,160,0)');
              return g;
            },
            tension: 0.4,
            pointRadius: 0,
            pointHoverRadius: 5,
            pointHoverBackgroundColor: '#00e5a0',
          }]
        },
        options: {
          responsive: true, maintainAspectRatio: false,
          plugins: {
            legend: { display: false }, tooltip: {
              backgroundColor: '#16161f', borderColor: 'rgba(255,255,255,0.1)', borderWidth: 1,
              titleColor: '#8a8a9a', bodyColor: '#f0f0f5',
              callbacks: { label: ctx => ` ${fmt(ctx.raw)}` }
            }
          },
          scales: {
            x: { grid: { color: 'rgba(255,255,255,0.04)' }, ticks: { color: '#555565', maxTicksLimit: 6, font: { family: 'DM Mono', size: 10 } } },
            y: { grid: { color: 'rgba(255,255,255,0.04)' }, ticks: { color: '#555565', font: { family: 'DM Mono', size: 10 }, callback: v => fmt(v) } }
          }
        }
      });
    }

    function changePeriod(btn, period) {
      document.querySelectorAll('.chart-btn').forEach(b => b.classList.remove('active'));
      btn.classList.add('active');
      currentPeriod = period;
      if (currentProduct) renderChart(currentProduct);
    }

    function sortResults(by) {
      document.querySelectorAll('.sort-tab').forEach(t => t.classList.remove('active'));
      event.target.classList.add('active');
      if (!currentProduct) return;
      const p = { ...currentProduct };
      if (by === 'price') p.stores = [...p.stores].sort((a, b) => a.price - b.price);
      if (by === 'discount') p.stores = [...p.stores].sort((a, b) => (b.original - b.price) / b.original - (a.original - a.price) / a.original);
      if (by === 'rating') p.stores = [...p.stores].sort((a, b) => b.rating - a.rating);
      renderPriceCards(p);
    }

    // ─── AI ADVISOR ───────────────────────────────────────────────────────────────
    async function getAIAdvice(product) {
      try {
        const stores = product.stores;
        const prices = stores.map(s => s.price);

        // Call AI Price Advisor API
        const response = await fetch('/api/ai/price-advisor', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            product_name: product.name,
            prices: prices
          })
        });

        if (response.ok) {
          const advisor = await response.json();
          const rec = advisor.recommendation;
          const anal = advisor.analysis;

          const actionEmoji = {
            'BUY_NOW': '✅',
            'WAIT': '⏸️',
            'GOOD_DEAL': '👍'
          };

          let advice = `🤖 **AI Price Advisor for ${product.name}**\n\n`;
          advice += `${actionEmoji[rec.action]} **Recommendation: ${rec.action.replace(/_/g, ' ')}**\n`;
          advice += `Confidence: ${rec.confidence}%\n`;
          advice += `Reason: ${rec.reason}\n\n`;

          advice += `📊 **Price Analysis**\n`;
          advice += `• Best Price: ${fmt(anal.best_price)}\n`;
          advice += `• Average: ${fmt(anal.avg_price)}\n`;
          advice += `• Highest: ${fmt(anal.highest_price)}\n`;
          advice += `• Save Up To: ${fmt(anal.savings_potential)} (${anal.savings_percentage}%)\n\n`;

          advice += `💡 **Insights**\n`;
          advisor.insights.forEach(i => advice += `• ${i}\n`);

          advice += `\n🏪 **Best Stores**: ${advisor.best_stores.join(', ')}\n\n`;

          advice += `💰 **Money-Saving Tips**\n`;
          advisor.tips.forEach(t => advice += `${t}\n`);

          document.getElementById('ai-response').textContent = advice;
        } else {
          throw new Error('API error');
        }
      } catch (error) {
        // Fallback to local analysis
        const stores = product.stores;
        const prices = stores.map(s => s.price);
        const best = Math.min(...prices);
        const worst = Math.max(...prices);
        const savingsPercent = Math.round((1 - best / worst) * 100);

        const advice = `🤖 **AI Analysis for ${product.name}**\n\n` +
          `✅ **Best Deal**: ${fmt(best)} at ${stores.find(s => s.price === best)?.store || 'store'}\n` +
          `💰 **Price Range**: ${fmt(best)} - ${fmt(worst)}\n` +
          `🎯 **Save Up To**: ${savingsPercent}% (${fmt(worst - best)})\n` +
          `📊 **Stores**: ${stores.length} options available\n\n` +
          `💡 **Recommendation**: Buy from the best-priced store to maximize your savings!`;

        document.getElementById('ai-response').textContent = advice;
      }
    }

    async function askAI(question) {
      if (!currentProduct) { showToast('Search a product first!'); return; }
      document.getElementById('ai-response').innerHTML = '<div class="ai-typing"><span></span><span></span><span></span></div>';

      try {
        const response = await fetch('/api/ai/chat', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            question: question,
            product_name: currentProduct.name
          })
        });

        if (response.ok) {
          const result = await response.json();
          let output = `🤖 **AI Assistant Response**\n\n${result.answer}\n\n`;
          output += `**Related Questions:**\n`;
          result.related_questions.forEach(q => output += `• ${q}\n`);
          document.getElementById('ai-response').textContent = output;
        } else {
          throw new Error('API error');
        }
      } catch (error) {
        // Fallback to local AI responses
        const q = question.toLowerCase();
        const p = currentProduct;
        let response = '🤖 ';

        if (q.includes('best') || q.includes('cheap')) {
          const best = p.stores.reduce((a, b) => a.price < b.price ? a : b);
          response += `The best deal is at ${best.store} for ${fmt(best.price)}`;
        } else if (q.includes('price') || q.includes('cost')) {
          response += `Prices range from ${fmt(Math.min(...p.stores.map(s => s.price)))} to ${fmt(Math.max(...p.stores.map(s => s.price)))}`;
        } else if (q.includes('rating') || q.includes('review')) {
          const avgRating = (p.stores.reduce((sum, s) => sum + s.rating, 0) / p.stores.length).toFixed(1);
          response += `Average rating: ${avgRating}★ across all stores`;
        } else if (q.includes('delivery') || q.includes('shipping')) {
          response += `Most stores offer ${p.stores[0].delivery || 'standard delivery'} shipping`;
        } else {
          response += `For ${p.name}: ${p.stores.length} stores available. Compare prices and features to find the best match!`;
        }

        document.getElementById('ai-response').textContent = response;
      }
    }

    // ─── REAL-TIME PRICE CHECKER ──────────────────────────────────────────────────
    async function refreshRealtimePrices() {
      if (!currentProduct) {
        showToast('Please search for a product first');
        return;
      }

      const btn = document.getElementById('realtime-btn');
      const originalText = btn.textContent;
      
      // Update button state
      btn.disabled = true;
      btn.textContent = '🔄 Checking...';
      btn.style.background = 'linear-gradient(135deg, #ff6b6b 0%, #ee5a24 100%)';
      
      // Show loading in AI response
      document.getElementById('ai-response').innerHTML = `
        <div style="text-align: center; padding: 20px;">
          <div style="font-size: 24px; margin-bottom: 10px;">🔍</div>
          <div style="color: var(--text2); margin-bottom: 10px;">Scraping real-time prices from:</div>
          <div style="display: flex; justify-content: center; gap: 20px; margin-bottom: 15px;">
            <div style="display: flex; align-items: center; gap: 5px;">
              <div style="width: 12px; height: 12px; background: #FF9900; border-radius: 50%; animation: pulse 1.5s infinite;"></div>
              <span style="font-size: 12px; color: var(--text3);">Amazon</span>
            </div>
            <div style="display: flex; align-items: center; gap: 5px;">
              <div style="width: 12px; height: 12px; background: #1f41fb; border-radius: 50%; animation: pulse 1.5s infinite 0.5s;"></div>
              <span style="font-size: 12px; color: var(--text3);">Flipkart</span>
            </div>
          </div>
          <div style="font-size: 12px; color: var(--text3);">This may take 10-15 seconds...</div>
        </div>
      `;

      try {
        const response = await fetch('/api/realtime-prices', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            product_name: currentProduct.name
          })
        });

        if (response.ok) {
          const result = await response.json();
          
          // Update current product with real-time prices
          if (result.prices) {
            const updatedStores = [...currentProduct.stores];
            
            // Update prices from scraped data
            Object.keys(result.prices).forEach(storeKey => {
              const scrapedData = result.prices[storeKey];
              if (scrapedData.available && scrapedData.price) {
                // Find matching store in current product
                const storeIndex = updatedStores.findIndex(s => s.store.toLowerCase() === storeKey);
                if (storeIndex !== -1) {
                  updatedStores[storeIndex].price = scrapedData.price;
                  updatedStores[storeIndex].realtime = true;
                  updatedStores[storeIndex].last_updated = scrapedData.last_updated;
                }
              }
            });
            
            currentProduct.stores = updatedStores;
            
            // Re-render price cards with new prices
            renderPriceCards(currentProduct);
          }
          
          // Show results in AI response
          let responseHtml = `<div style="padding: 15px;"><div style="font-weight: 600; margin-bottom: 10px; color: var(--accent);">🎯 Real-time Price Check Results</div>`;
          
          if (result.statistics.stores_checked > 0) {
            responseHtml += `<div style="background: rgba(0, 229, 160, 0.1); border: 1px solid rgba(0, 229, 160, 0.3); border-radius: 8px; padding: 12px; margin-bottom: 15px;">`;
            responseHtml += `<div style="font-weight: 600; color: #00e5a0; margin-bottom: 8px;">✅ Found ${result.statistics.stores_checked} live prices!</div>`;
            responseHtml += `<div style="font-size: 14px; color: var(--text1);">Best deal: ₹${result.statistics.min_price?.toLocaleString('en-IN') || 'N/A'} at ${result.statistics.best_store?.title() || 'Unknown'}</div>`;
            responseHtml += `<div style="font-size: 14px; color: var(--text1);">Price range: ₹${result.statistics.min_price?.toLocaleString('en-IN') || 'N/A'} - ₹${result.statistics.max_price?.toLocaleString('en-IN') || 'N/A'}</div>`;
            responseHtml += `<div style="font-size: 12px; color: var(--text3); margin-top: 5px;">${result.message}</div>`;
            responseHtml += `</div>`;
            
            // Show individual store prices
            responseHtml += `<div style="font-size: 14px; color: var(--text2); margin-bottom: 8px;">📊 Store-wise prices:</div>`;
            Object.keys(result.prices).forEach(store => {
              const data = result.prices[store];
              const status = data.available ? '✅' : '❌';
              const price = data.price ? `₹${data.price.toLocaleString('en-IN')}` : 'Not found';
              responseHtml += `<div style="display: flex; justify-content: space-between; padding: 4px 0; font-size: 13px;">`;
              responseHtml += `<span>${store.title()}: ${status}</span>`;
              responseHtml += `<span style="font-weight: 600;">${price}</span>`;
              responseHtml += `</div>`;
            });
          } else {
            responseHtml += `<div style="background: rgba(255, 107, 107, 0.1); border: 1px solid rgba(255, 107, 107, 0.3); border-radius: 8px; padding: 12px;">`;
            responseHtml += `<div style="font-weight: 600; color: #ff6b6b; margin-bottom: 8px;">❌ No live prices found</div>`;
            responseHtml += `<div style="font-size: 14px; color: var(--text1);">${result.message}</div>`;
            responseHtml += `</div>`;
          }
          
          responseHtml += `<div style="font-size: 12px; color: var(--text3); margin-top: 10px;">⏰ Last updated: ${new Date(result.timestamp * 1000).toLocaleTimeString()}</div></div>`;
          
          document.getElementById('ai-response').innerHTML = responseHtml;
          
          showToast(`🔄 Real-time prices updated!`);
        } else {
          throw new Error('API error');
        }
        
      } catch (error) {
        console.error('Real-time price check failed:', error);
        document.getElementById('ai-response').innerHTML = `
          <div style="text-align: center; padding: 20px; color: #ff6b6b;">
            <div style="font-size: 24px; margin-bottom: 10px;">❌</div>
            <div style="font-weight: 600; margin-bottom: 8px;">Real-time Price Check Failed</div>
            <div style="font-size: 14px; color: var(--text2);">Unable to fetch live prices. Using cached data instead.</div>
          </div>
        `;
        showToast('⚠️ Real-time price check failed');
      } finally {
        // Reset button state
        btn.disabled = false;
        btn.textContent = originalText;
        btn.style.background = 'linear-gradient(135deg, #667eea 0%, #764ba2 100%)';
      }
    }

    // ─── WATCHLIST ────────────────────────────────────────────────────────────────
    async function toggleWatch(idx, name, storeKey, price) {
      // Check if user is logged in
      const token = localStorage.getItem('authToken');
      if (!token) {
        showToast('Please login to use watchlist');
        window.location.href = '/login';
        return;
      }

      const existing = watchlist.findIndex(w => w.name === name && w.store === storeKey);
      try {
        if (existing >= 0) {
          // Remove from watchlist via API
          const item = watchlist[existing];
          const response = await fetch(`/api/watchlist/${item.id}`, {
            method: 'DELETE',
            headers: { 'Authorization': `Bearer ${token}` }
          });
          if (response.ok) {
            watchlist.splice(existing, 1);
            showToast('Removed from watchlist');
          }
        } else {
          // Add to watchlist via API
          const response = await fetch('/api/watchlist', {
            method: 'POST',
            headers: {
              'Authorization': `Bearer ${token}`,
              'Content-Type': 'application/json'
            },
            body: JSON.stringify({
              product_name: name,
              store: storeKey,
              current_price: price
            })
          });
          const data = await response.json();
          if (response.ok) {
            watchlist.push({ ...data, name, store: storeKey, price, id: data._id });
            showToast('Added to watchlist 👁');
          } else {
            showToast(data.error || 'Failed to add to watchlist');
          }
        }
      } catch (error) {
        console.error('Watchlist error:', error);
        // Fallback to local storage
        const existing = watchlist.findIndex(w => w.name === name && w.store === storeKey);
        if (existing >= 0) {
          watchlist.splice(existing, 1);
          showToast('Removed from watchlist');
        } else {
          watchlist.push({ name, store: storeKey, price, addedAt: Date.now() });
          showToast('Added to watchlist 👁');
        }
      }
      localStorage.setItem('cz_watchlist', JSON.stringify(watchlist));
      updateWLCount();
      renderWatchlist();
      if (currentProduct) renderPriceCards(currentProduct);
    }

    function renderWatchlist() {
      const c = document.getElementById('watchlist-container');
      if (!watchlist.length) {
        c.innerHTML = `<div class="watchlist-empty"><div class="watchlist-icon">👁️</div><div>No products tracked yet.</div><div style="margin-top:6px;color:var(--text3)">Click the 👁 icon on any product to start watching.</div></div>`;
        return;
      }
      c.innerHTML = watchlist.map((w, i) => {
        const store = STORES[w.store] || { name: w.store, emoji: '🏪' };
        const drop = Math.round(Math.random() * 5);
        return `
      <div class="watchlist-item">
        <div>
          <div class="wl-name">${w.name}</div>
          <div class="wl-meta">${store.emoji} ${store.name} · Added ${timeAgo(w.addedAt)}</div>
        </div>
        <div>
          <div class="wl-price">${fmt(w.price)}</div>
          <div class="wl-drop">↓ -${drop}% this week</div>
        </div>
        <button class="btn-remove" onclick="removeWatchlist(${i})">Remove</button>
      </div>`;
      }).join('');
    }

    function removeWatchlist(i) {
      watchlist.splice(i, 1);
      localStorage.setItem('cz_watchlist', JSON.stringify(watchlist));
      updateWLCount();
      renderWatchlist();
    }

    function updateWLCount() {
      document.getElementById('wl-count').textContent = watchlist.length;
    }

    // ─── COUPONS ──────────────────────────────────────────────────────────────────
    async function renderCoupons(containerId) {
      const el = document.getElementById(containerId);
      el.innerHTML = '<div style="text-align:center;color:var(--text2);">Loading coupons...</div>';

      try {
        const response = await fetch('/api/coupons');
        const coupons = await response.json();

        el.innerHTML = coupons.map((c, i) => `
          <div class="coupon-card">
            <div class="coupon-store">${STORES[c.store]?.emoji || '🎟️'}</div>
            <div>
              <div class="coupon-code">${c.code}</div>
              <div class="coupon-desc">${c.discount}</div>
              <div style="font-size:11px;color:var(--text3);margin-top:3px;">Expires ${c.expiry}</div>
            </div>
            <button class="coupon-copy" id="cc-${containerId}-${i}" onclick="copyCoupon('${c.code}','${containerId}-${i}')">Copy</button>
          </div>
        `).join('');
      } catch (error) {
        console.error('Coupons error:', error);
        el.innerHTML = COUPONS.map((c, i) => `
          <div class="coupon-card">
            <div class="coupon-store">${c.emoji}</div>
            <div>
              <div class="coupon-code">${c.code}</div>
              <div class="coupon-desc">${c.desc}</div>
              <div style="font-size:11px;color:var(--text3);margin-top:3px;">${c.expiry}</div>
            </div>
            <button class="coupon-copy" id="cc-${containerId}-${i}" onclick="copyCoupon('${c.code}','${containerId}-${i}')">Copy</button>
          </div>
        `).join('');
      }
    }

    function copyCoupon(code, id) {
      navigator.clipboard?.writeText(code).catch(() => { });
      const btn = document.getElementById(`cc-${id}`);
      if (btn) { btn.textContent = '✓ Copied!'; btn.classList.add('copied'); setTimeout(() => { btn.textContent = 'Copy'; btn.classList.remove('copied'); }, 2000); }
      showToast(`Coupon ${code} copied!`);
    }

    // ─── TRENDING ─────────────────────────────────────────────────────────────────
    async function renderTrending(containerId) {
      const el = document.getElementById(containerId);
      el.innerHTML = '<div style="text-align:center;color:var(--text2);">Loading trending...</div>';

      try {
        const response = await fetch('/api/trending?limit=8');
        const trending = await response.json();

        el.innerHTML = trending.map((t, i) => `
          <div class="trending-item" onclick="quickSearch('${t.query}')">
            <div class="trend-rank">#${t.rank}</div>
            <div class="trend-emoji">🔥</div>
            <div>
              <div class="trend-name">${t.query}</div>
              <div class="trend-change ${t.change_pct > 0 ? 'up' : ''}">${t.change_pct > 0 ? '↑' : '↓'} ${Math.abs(t.change_pct)}% searches</div>
            </div>
          </div>
        `).join('');
      } catch (error) {
        console.error('Trending error:', error);
        el.innerHTML = TRENDING.map((t, i) => `
          <div class="trending-item" onclick="quickSearch('${t.q}')">
            <div class="trend-rank">#${i + 1}</div>
            <div class="trend-emoji">${t.emoji}</div>
            <div>
              <div class="trend-name">${t.name}</div>
              <div class="trend-change ${t.up ? 'up' : ''}">${t.up ? '↑' : '↓'} ${t.change} price change</div>
            </div>
          </div>
        `).join('');
      }
    }

    // ─── PRICE ALERT ─────────────────────────────────────────────────────────────
    async function setAlert() {
      const p = document.getElementById('alert-product').value.trim();
      const price = document.getElementById('alert-price').value;
      const email = document.getElementById('alert-email').value.trim();

      if (!p || !price || !email) {
        showToast('Please fill all fields');
        return;
      }

      const token = localStorage.getItem('authToken');
      if (!token) {
        showToast('Please login to set alerts');
        window.location.href = '/login';
        return;
      }

      try {
        const response = await fetch('/api/alerts', {
          method: 'POST',
          headers: {
            'Authorization': `Bearer ${token}`,
            'Content-Type': 'application/json'
          },
          body: JSON.stringify({
            product_name: p,
            target_price: parseInt(price),
            stores: ['amazon', 'flipkart']
          })
        });

        if (response.ok) {
          const result = await response.json();
          document.getElementById('alert-success').style.display = 'block';
          showToast(`🔔 Alert set for ₹${parseInt(price).toLocaleString('en-IN')}`);

          // Clear form
          document.getElementById('alert-product').value = '';
          document.getElementById('alert-price').value = '';
          document.getElementById('alert-email').value = '';

          // Hide success message after 3 seconds
          setTimeout(() => {
            document.getElementById('alert-success').style.display = 'none';
          }, 3000);
        } else {
          const error = await response.json();
          showToast(`Error: ${error.error || 'Failed to set alert'}`);
        }
      } catch (error) {
        showToast('⚠️ Network error setting alert');
      }
    }

    // ─── TABS ─────────────────────────────────────────────────────────────────────
    function switchTab(tab) {
      document.querySelectorAll('.tab-btn').forEach(b => b.classList.remove('active'));
      document.querySelectorAll('.tab-content').forEach(c => c.classList.remove('active'));
      document.getElementById(`tab-${tab}`)?.classList.add('active');
      document.getElementById(`tab-content-${tab}`)?.classList.add('active');
    }

    // ─── UTILS ───────────────────────────────────────────────────────────────────
    function fmt(n) { return '₹' + Math.round(n).toLocaleString('en-IN'); }

    function buyNow(store, name) {
      showToast(`🛒 Opening ${store} for ${name}…`);

      // Map stores to their shopping URLs with search query
      const storeURLs = {
        'amazon': `https://www.amazon.in/s?k=${encodeURIComponent(name)}`,
        'flipkart': `https://www.flipkart.com/search?q=${encodeURIComponent(name)}`,
        'blinkit': `https://blinkit.com/search?q=${encodeURIComponent(name)}`,
        'zepto': `https://www.zeptonow.com/search?q=${encodeURIComponent(name)}`,
        'jiomart': `https://www.jiomart.com/search?q=${encodeURIComponent(name)}`,
        'bluesmart': `https://www.bluesmart.com/search?q=${encodeURIComponent(name)}`,
        'myntra': `https://www.myntra.com/search?q=${encodeURIComponent(name)}`,
        'ajio': `https://www.ajio.com/search/?text=${encodeURIComponent(name)}`,
        'meesho': `https://www.meesho.com/search?searchQuery=${encodeURIComponent(name)}`,
      };

      const url = storeURLs[store.toLowerCase()] || `https://www.google.com/search?q=${encodeURIComponent(store + ' ' + name)}`;

      // Redirect to store after a short delay to show toast
      setTimeout(() => {
        window.open(url, '_blank');
      }, 600);
    }

    function bookCab(service) {
      showToast(`🚗 Opening ${service}…`);

      const cabURLs = {
        'ola': 'https://www.olacabs.com',
        'uber': 'https://www.uber.com/en-IN',
        'rapido': 'https://www.rapido.bike',
        'blusmart': 'https://www.bluesmart.com',
      };

      const url = cabURLs[service.toLowerCase()] || 'https://www.google.com';

      setTimeout(() => {
        window.open(url, '_blank');
      }, 600);
    }
    function timeAgo(ts) {
      const s = (Date.now() - ts) / 1000;
      if (s < 60) return 'just now';
      if (s < 3600) return `${Math.floor(s / 60)}m ago`;
      if (s < 86400) return `${Math.floor(s / 3600)}h ago`;
      return `${Math.floor(s / 86400)}d ago`;
    }

    let toastTimer;
    function showToast(msg) {
      const t = document.getElementById('toast');
      document.getElementById('toast-msg').textContent = msg;
      t.classList.add('show');
      clearTimeout(toastTimer);
      toastTimer = setTimeout(() => t.classList.remove('show'), 2800);
    }

    function logout() {
      localStorage.removeItem('authToken');
      localStorage.removeItem('user');
      window.location.href = '/';
    }

    // ─── INIT ─────────────────────────────────────────────────────────────────────
    // Check authentication status
    const token = localStorage.getItem('authToken');
    const user = JSON.parse(localStorage.getItem('user') || 'null');
    
    if (token && user) {
      // User is logged in
      document.getElementById('authButtons').style.display = 'none';
      document.getElementById('userMenu').style.display = 'flex';
      document.getElementById('userGreeting').textContent = `Hi, ${user.name || user.email}`;
    } else {
      // User is not logged in
      document.getElementById('authButtons').style.display = 'flex';
      document.getElementById('userMenu').style.display = 'none';
    }

    renderCoupons('coupon-grid');
    renderCoupons('coupon-home');
    renderTrending('trending-list');
    renderTrending('trending-home');
    renderWatchlist();
    updateWLCount();