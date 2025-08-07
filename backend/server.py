from fastapi import FastAPI, HTTPException, Depends, status
from fastapi.middleware.cors import CORSMiddleware
from fastapi.security import HTTPBearer, HTTPAuthorizationCredentials
from pydantic import BaseModel
from typing import List, Optional
import os
from pymongo import MongoClient
from datetime import datetime, timedelta
import qrcode
import io
import base64
import uuid
import json
import jwt
from passlib.context import CryptContext
import hashlib

app = FastAPI()

# CORS middleware
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Security setup
security = HTTPBearer()
pwd_context = CryptContext(schemes=["bcrypt"], deprecated="auto")
SECRET_KEY = "parking_app_secret_key_2025"  # In production, use environment variable
ALGORITHM = "HS256"

# MongoDB connection
MONGO_URL = os.environ.get('MONGO_URL', 'mongodb://localhost:27017')
client = MongoClient(MONGO_URL)
db = client.parking_app

# Collections
spaces_collection = db.parking_spaces
bookings_collection = db.bookings
users_collection = db.users
analytics_collection = db.analytics

# Initialize default admin user and employee accounts
def init_default_users():
    if users_collection.count_documents({}) == 0:
        default_users = [
            {
                "username": "admin",
                "password": pwd_context.hash("admin123"),
                "role": "admin",
                "full_name": "System Administrator",
                "email": "admin@parkingapp.com",
                "created_at": datetime.utcnow(),
                "is_active": True
            },
            {
                "username": "operator1",
                "password": pwd_context.hash("operator123"),
                "role": "operator",
                "full_name": "Parking Operator",
                "email": "operator@parkingapp.com",
                "created_at": datetime.utcnow(),
                "is_active": True
            },
            {
                "username": "attendant1",
                "password": pwd_context.hash("attendant123"),
                "role": "attendant",
                "full_name": "Parking Attendant",
                "email": "attendant@parkingapp.com",
                "created_at": datetime.utcnow(),
                "is_active": True
            }
        ]
        users_collection.insert_many(default_users)
        print("✅ Default users initialized")

# Initialize 100 parking spaces if not exists
def init_parking_spaces():
    if spaces_collection.count_documents({}) == 0:
        spaces = []
        for i in range(1, 101):
            spaces.append({
                "space_id": i,
                "is_occupied": False,
                "zone": f"Zone-{((i-1) // 25) + 1}",  # 4 zones of 25 spaces each
                "created_at": datetime.utcnow(),
                "maintenance_status": "active",  # active, maintenance, disabled
                "hourly_rate": 10.0
            })
        spaces_collection.insert_many(spaces)

# Models
class LoginRequest(BaseModel):
    username: str
    password: str

class UserCreate(BaseModel):
    username: str
    password: str
    role: str
    full_name: str
    email: str

class UserUpdate(BaseModel):
    full_name: Optional[str] = None
    email: Optional[str] = None
    role: Optional[str] = None
    is_active: Optional[bool] = None

class SpaceUpdate(BaseModel):
    maintenance_status: Optional[str] = None
    hourly_rate: Optional[float] = None
    zone: Optional[str] = None

class BookingRequest(BaseModel):
    space_id: int
    user_name: str
    phone: str
    duration_hours: int
    vehicle_number: str

class PaymentConfirmation(BaseModel):
    booking_id: str
    transaction_id: str
    payment_amount: float

class PricingUpdate(BaseModel):
    base_rate: float
    peak_hours_multiplier: Optional[float] = 1.5
    weekend_multiplier: Optional[float] = 1.2

# Authentication functions
def verify_password(plain_password, hashed_password):
    return pwd_context.verify(plain_password, hashed_password)

def get_password_hash(password):
    return pwd_context.hash(password)

def create_access_token(data: dict, expires_delta: Optional[timedelta] = None):
    to_encode = data.copy()
    if expires_delta:
        expire = datetime.utcnow() + expires_delta
    else:
        expire = datetime.utcnow() + timedelta(hours=24)
    to_encode.update({"exp": expire})
    encoded_jwt = jwt.encode(to_encode, SECRET_KEY, algorithm=ALGORITHM)
    return encoded_jwt

def get_current_user(credentials: HTTPAuthorizationCredentials = Depends(security)):
    try:
        payload = jwt.decode(credentials.credentials, SECRET_KEY, algorithms=[ALGORITHM])
        username: str = payload.get("sub")
        if username is None:
            raise HTTPException(status_code=401, detail="Invalid authentication credentials")
    except jwt.PyJWTError:
        raise HTTPException(status_code=401, detail="Invalid authentication credentials")
    
    user = users_collection.find_one({"username": username}, {"_id": 0})
    if user is None:
        raise HTTPException(status_code=401, detail="User not found")
    return user

def require_role(allowed_roles: List[str]):
    def role_checker(current_user: dict = Depends(get_current_user)):
        if current_user["role"] not in allowed_roles:
            raise HTTPException(status_code=403, detail="Insufficient permissions")
        return current_user
    return role_checker

# UPI Configuration
UPI_ID = "parkingapp@upi"
UPI_NAME = "Smart Parking"

def generate_upi_qr(amount: float, booking_id: str):
    """Generate UPI payment QR code"""
    upi_string = f"upi://pay?pa={UPI_ID}&pn={UPI_NAME}&am={amount}&cu=INR&tn=Parking Payment {booking_id}"
    
    qr = qrcode.QRCode(version=1, box_size=10, border=5)
    qr.add_data(upi_string)
    qr.make(fit=True)
    
    img = qr.make_image(fill_color="black", back_color="white")
    
    img_io = io.BytesIO()
    img.save(img_io, 'PNG')
    img_io.seek(0)
    img_base64 = base64.b64encode(img_io.getvalue()).decode()
    
    return f"data:image/png;base64,{img_base64}"

def generate_receipt_qr(booking_data: dict):
    """Generate receipt verification QR code"""
    qr_data = {
        "booking_id": booking_data["booking_id"],
        "space_id": booking_data["space_id"],
        "vehicle_number": booking_data["vehicle_number"],
        "valid_until": booking_data["valid_until"].isoformat(),
        "amount_paid": booking_data["amount_paid"]
    }
    
    qr = qrcode.QRCode(version=1, box_size=10, border=5)
    qr.add_data(json.dumps(qr_data))
    qr.make(fit=True)
    
    img = qr.make_image(fill_color="black", back_color="white")
    
    img_io = io.BytesIO()
    img.save(img_io, 'PNG')
    img_io.seek(0)
    img_base64 = base64.b64encode(img_io.getvalue()).decode()
    
    return f"data:image/png;base64,{img_base64}"

def log_analytics(event_type: str, user_role: str, details: dict):
    """Log analytics data"""
    analytics_collection.insert_one({
        "event_type": event_type,
        "user_role": user_role,
        "details": details,
        "timestamp": datetime.utcnow()
    })

# Initialize data on startup
init_default_users()
init_parking_spaces()

# Authentication Routes
@app.post("/api/auth/login")
async def login(login_request: LoginRequest):
    """User login"""
    user = users_collection.find_one({"username": login_request.username})
    
    if not user or not verify_password(login_request.password, user["password"]):
        raise HTTPException(status_code=401, detail="Invalid credentials")
    
    if not user.get("is_active", True):
        raise HTTPException(status_code=401, detail="Account is disabled")
    
    access_token = create_access_token(data={"sub": user["username"]})
    
    log_analytics("login", user["role"], {"username": user["username"]})
    
    return {
        "access_token": access_token,
        "token_type": "bearer",
        "user": {
            "username": user["username"],
            "role": user["role"],
            "full_name": user["full_name"],
            "email": user["email"]
        }
    }

@app.get("/api/auth/me")
async def get_current_user_info(current_user: dict = Depends(get_current_user)):
    """Get current user information"""
    return {
        "username": current_user["username"],
        "role": current_user["role"],
        "full_name": current_user["full_name"],
        "email": current_user["email"]
    }

# Admin-only routes
@app.get("/api/admin/users")
async def get_all_users(current_user: dict = Depends(require_role(["admin"]))):
    """Get all users (admin only)"""
    users = list(users_collection.find({}, {"password": 0, "_id": 0}))
    return {"users": users}

@app.post("/api/admin/users")
async def create_user(user_data: UserCreate, current_user: dict = Depends(require_role(["admin"]))):
    """Create new user (admin only)"""
    # Check if username exists
    if users_collection.find_one({"username": user_data.username}):
        raise HTTPException(status_code=400, detail="Username already exists")
    
    new_user = {
        "username": user_data.username,
        "password": get_password_hash(user_data.password),
        "role": user_data.role,
        "full_name": user_data.full_name,
        "email": user_data.email,
        "created_at": datetime.utcnow(),
        "is_active": True
    }
    
    users_collection.insert_one(new_user)
    log_analytics("user_created", current_user["role"], {"new_user": user_data.username})
    
    return {"message": "User created successfully"}

@app.put("/api/admin/users/{username}")
async def update_user(username: str, user_update: UserUpdate, current_user: dict = Depends(require_role(["admin"]))):
    """Update user (admin only)"""
    update_data = {k: v for k, v in user_update.dict().items() if v is not None}
    
    if not update_data:
        raise HTTPException(status_code=400, detail="No update data provided")
    
    result = users_collection.update_one({"username": username}, {"$set": update_data})
    
    if result.matched_count == 0:
        raise HTTPException(status_code=404, detail="User not found")
    
    log_analytics("user_updated", current_user["role"], {"updated_user": username, "changes": update_data})
    
    return {"message": "User updated successfully"}

@app.delete("/api/admin/users/{username}")
async def delete_user(username: str, current_user: dict = Depends(require_role(["admin"]))):
    """Delete user (admin only)"""
    if username == current_user["username"]:
        raise HTTPException(status_code=400, detail="Cannot delete your own account")
    
    result = users_collection.delete_one({"username": username})
    
    if result.deleted_count == 0:
        raise HTTPException(status_code=404, detail="User not found")
    
    log_analytics("user_deleted", current_user["role"], {"deleted_user": username})
    
    return {"message": "User deleted successfully"}

# Admin and Operator routes
@app.get("/api/admin/dashboard/stats")
async def get_dashboard_stats(current_user: dict = Depends(require_role(["admin", "operator"]))):
    """Get dashboard statistics"""
    total_spaces = spaces_collection.count_documents({})
    occupied_spaces = spaces_collection.count_documents({"is_occupied": True})
    available_spaces = total_spaces - occupied_spaces
    
    # Today's bookings
    today_start = datetime.utcnow().replace(hour=0, minute=0, second=0, microsecond=0)
    today_bookings = bookings_collection.count_documents({"created_at": {"$gte": today_start}})
    
    # Revenue calculation
    total_revenue = 0
    revenue_cursor = bookings_collection.find({"payment_confirmed": True}, {"amount_paid": 1})
    for booking in revenue_cursor:
        total_revenue += booking.get("amount_paid", 0)
    
    today_revenue = 0
    today_revenue_cursor = bookings_collection.find({
        "payment_confirmed": True,
        "created_at": {"$gte": today_start}
    }, {"amount_paid": 1})
    for booking in today_revenue_cursor:
        today_revenue += booking.get("amount_paid", 0)
    
    # Maintenance spaces
    maintenance_spaces = spaces_collection.count_documents({"maintenance_status": "maintenance"})
    
    return {
        "total_spaces": total_spaces,
        "occupied_spaces": occupied_spaces,
        "available_spaces": available_spaces,
        "maintenance_spaces": maintenance_spaces,
        "occupancy_rate": (occupied_spaces / total_spaces * 100) if total_spaces > 0 else 0,
        "today_bookings": today_bookings,
        "total_revenue": total_revenue,
        "today_revenue": today_revenue
    }

@app.put("/api/admin/spaces/{space_id}")
async def update_space(space_id: int, space_update: SpaceUpdate, current_user: dict = Depends(require_role(["admin", "operator"]))):
    """Update parking space configuration"""
    update_data = {k: v for k, v in space_update.dict().items() if v is not None}
    
    if not update_data:
        raise HTTPException(status_code=400, detail="No update data provided")
    
    result = spaces_collection.update_one({"space_id": space_id}, {"$set": update_data})
    
    if result.matched_count == 0:
        raise HTTPException(status_code=404, detail="Space not found")
    
    log_analytics("space_updated", current_user["role"], {"space_id": space_id, "changes": update_data})
    
    return {"message": "Space updated successfully"}

@app.post("/api/admin/spaces/{space_id}/release")
async def admin_release_space(space_id: int, current_user: dict = Depends(require_role(["admin", "operator"]))):
    """Admin/Operator release parking space"""
    result = spaces_collection.update_one(
        {"space_id": space_id},
        {"$set": {"is_occupied": False}}
    )
    
    if result.modified_count == 0:
        raise HTTPException(status_code=404, detail="Space not found or already available")
    
    # Mark related bookings as inactive
    bookings_collection.update_many(
        {"space_id": space_id, "is_active": True},
        {"$set": {"is_active": False, "ended_at": datetime.utcnow()}}
    )
    
    log_analytics("space_released", current_user["role"], {"space_id": space_id, "released_by": current_user["username"]})
    
    return {"success": True, "message": f"Space {space_id} released successfully"}

@app.get("/api/admin/bookings")
async def get_all_bookings(current_user: dict = Depends(require_role(["admin", "operator"]))):
    """Get all bookings with pagination"""
    bookings = list(bookings_collection.find({}, {"_id": 0}).sort("created_at", -1).limit(100))
    
    # Convert datetime objects to ISO strings
    for booking in bookings:
        for field in ["valid_until", "created_at", "payment_confirmed_at", "ended_at"]:
            if field in booking and isinstance(booking[field], datetime):
                booking[field] = booking[field].isoformat()
    
    return {"bookings": bookings}

@app.get("/api/admin/analytics")
async def get_analytics(current_user: dict = Depends(require_role(["admin"]))):
    """Get system analytics (admin only)"""
    # Recent activities
    recent_activities = list(analytics_collection.find({}, {"_id": 0}).sort("timestamp", -1).limit(50))
    
    for activity in recent_activities:
        if isinstance(activity.get("timestamp"), datetime):
            activity["timestamp"] = activity["timestamp"].isoformat()
    
    # Usage statistics
    today_start = datetime.utcnow().replace(hour=0, minute=0, second=0, microsecond=0)
    week_start = today_start - timedelta(days=7)
    
    weekly_bookings = bookings_collection.count_documents({"created_at": {"$gte": week_start}})
    weekly_revenue = 0
    weekly_revenue_cursor = bookings_collection.find({
        "payment_confirmed": True,
        "created_at": {"$gte": week_start}
    }, {"amount_paid": 1})
    for booking in weekly_revenue_cursor:
        weekly_revenue += booking.get("amount_paid", 0)
    
    return {
        "recent_activities": recent_activities,
        "weekly_stats": {
            "bookings": weekly_bookings,
            "revenue": weekly_revenue
        }
    }

# Original customer routes (updated with analytics)
@app.get("/api/spaces")
async def get_parking_spaces():
    """Get all parking spaces with their status"""
    spaces = list(spaces_collection.find({}, {"_id": 0}).sort("space_id"))
    return {"spaces": spaces}

@app.get("/api/spaces/available")
async def get_available_spaces():
    """Get only available parking spaces"""
    available_spaces = list(spaces_collection.find({"is_occupied": False, "maintenance_status": "active"}, {"_id": 0}).sort("space_id"))
    return {"available_spaces": available_spaces}

@app.post("/api/booking/create")
async def create_booking(booking_request: BookingRequest):
    """Create a new parking booking"""
    # Check if space is available
    space = spaces_collection.find_one({"space_id": booking_request.space_id})
    if not space:
        raise HTTPException(status_code=404, detail="Parking space not found")
    
    if space["is_occupied"] or space.get("maintenance_status") != "active":
        raise HTTPException(status_code=400, detail="Parking space is not available")
    
    # Generate booking ID
    booking_id = str(uuid.uuid4())[:8].upper()
    
    # Calculate amount using space-specific rate
    hourly_rate = space.get("hourly_rate", 10.0)
    amount = booking_request.duration_hours * hourly_rate
    
    # Calculate validity
    valid_until = datetime.utcnow() + timedelta(hours=booking_request.duration_hours)
    
    # Create booking record
    booking_data = {
        "booking_id": booking_id,
        "space_id": booking_request.space_id,
        "user_name": booking_request.user_name,
        "phone": booking_request.phone,
        "vehicle_number": booking_request.vehicle_number,
        "duration_hours": booking_request.duration_hours,
        "amount_paid": amount,
        "valid_until": valid_until,
        "created_at": datetime.utcnow(),
        "payment_confirmed": False,
        "is_active": True
    }
    
    # Insert booking
    bookings_collection.insert_one(booking_data)
    
    # Generate UPI QR code
    upi_qr = generate_upi_qr(amount, booking_id)
    
    # Log analytics
    log_analytics("booking_created", "customer", {"booking_id": booking_id, "space_id": booking_request.space_id})
    
    # Remove MongoDB ObjectId for JSON serialization
    space_details = {
        "space_id": space["space_id"],
        "is_occupied": space["is_occupied"],
        "zone": space["zone"]
    }
    
    return {
        "booking_id": booking_id,
        "amount": amount,
        "upi_id": UPI_ID,
        "upi_qr_code": upi_qr,
        "valid_until": valid_until.isoformat(),
        "space_details": space_details
    }

@app.post("/api/payment/confirm")
async def confirm_payment(payment: PaymentConfirmation):
    """Confirm payment and generate receipt"""
    # Find booking
    booking = bookings_collection.find_one({"booking_id": payment.booking_id})
    if not booking:
        raise HTTPException(status_code=404, detail="Booking not found")
    
    if booking["payment_confirmed"]:
        raise HTTPException(status_code=400, detail="Payment already confirmed")
    
    # Update booking with payment confirmation
    bookings_collection.update_one(
        {"booking_id": payment.booking_id},
        {
            "$set": {
                "payment_confirmed": True,
                "transaction_id": payment.transaction_id,
                "payment_confirmed_at": datetime.utcnow()
            }
        }
    )
    
    # Mark space as occupied
    spaces_collection.update_one(
        {"space_id": booking["space_id"]},
        {"$set": {"is_occupied": True, "occupied_at": datetime.utcnow()}}
    )
    
    # Get updated booking
    updated_booking = bookings_collection.find_one({"booking_id": payment.booking_id})
    
    # Generate receipt QR code
    receipt_qr = generate_receipt_qr(updated_booking)
    
    # Log analytics
    log_analytics("payment_confirmed", "customer", {"booking_id": payment.booking_id, "amount": payment.payment_amount})
    
    return {
        "success": True,
        "receipt": {
            "booking_id": payment.booking_id,
            "space_id": booking["space_id"],
            "user_name": booking["user_name"],
            "vehicle_number": booking["vehicle_number"],
            "amount_paid": booking["amount_paid"],
            "duration_hours": booking["duration_hours"],
            "valid_until": booking["valid_until"].isoformat(),
            "transaction_id": payment.transaction_id,
            "receipt_qr_code": receipt_qr,
            "created_at": booking["created_at"].isoformat()
        }
    }

@app.post("/api/verify-qr")
async def verify_qr_code(qr_data: dict, current_user: dict = Depends(get_current_user)):
    """Verify QR code for parking owner"""
    try:
        booking_info = qr_data.get("qr_content", {})
        
        if isinstance(booking_info, str):
            booking_info = json.loads(booking_info)
        
        booking_id = booking_info.get("booking_id")
        if not booking_id:
            raise HTTPException(status_code=400, detail="Invalid QR code")
        
        booking = bookings_collection.find_one({"booking_id": booking_id})
        if not booking:
            raise HTTPException(status_code=404, detail="Booking not found")
        
        if not booking["payment_confirmed"]:
            return {"valid": False, "message": "Payment not confirmed"}
        
        if datetime.utcnow() > booking["valid_until"]:
            return {"valid": False, "message": "Booking expired"}
        
        if not booking["is_active"]:
            return {"valid": False, "message": "Booking is inactive"}
        
        # Log verification
        log_analytics("qr_verified", current_user["role"], {"booking_id": booking_id, "verified_by": current_user["username"]})
        
        return {
            "valid": True,
            "message": "Valid parking receipt",
            "booking_details": {
                "booking_id": booking["booking_id"],
                "space_id": booking["space_id"],
                "user_name": booking["user_name"],
                "vehicle_number": booking["vehicle_number"],
                "amount_paid": booking["amount_paid"],
                "valid_until": booking["valid_until"].isoformat(),
                "hours_remaining": max(0, (booking["valid_until"] - datetime.utcnow()).total_seconds() / 3600)
            }
        }
        
    except Exception as e:
        raise HTTPException(status_code=400, detail=f"Error verifying QR code: {str(e)}")

@app.get("/api/bookings/active")
async def get_active_bookings():
    """Get all active bookings"""
    bookings = list(bookings_collection.find(
        {"is_active": True, "payment_confirmed": True}, 
        {"_id": 0}
    ).sort("created_at", -1))
    
    # Convert datetime objects to ISO strings for JSON serialization
    for booking in bookings:
        if isinstance(booking.get("valid_until"), datetime):
            booking["valid_until"] = booking["valid_until"].isoformat()
        if isinstance(booking.get("created_at"), datetime):
            booking["created_at"] = booking["created_at"].isoformat()
        if isinstance(booking.get("payment_confirmed_at"), datetime):
            booking["payment_confirmed_at"] = booking["payment_confirmed_at"].isoformat()
    
    return {"active_bookings": bookings}

@app.get("/")
async def root():
    return {"message": "Smart Parking API is running"}

if __name__ == "__main__":
    import uvicorn
    uvicorn.run(app, host="0.0.0.0", port=8001)