from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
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

app = FastAPI()

# CORS middleware
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# MongoDB connection
MONGO_URL = os.environ.get('MONGO_URL', 'mongodb://localhost:27017')
client = MongoClient(MONGO_URL)
db = client.parking_app

# Collections
spaces_collection = db.parking_spaces
bookings_collection = db.bookings

# Initialize 100 parking spaces if not exists
def init_parking_spaces():
    if spaces_collection.count_documents({}) == 0:
        spaces = []
        for i in range(1, 101):
            spaces.append({
                "space_id": i,
                "is_occupied": False,
                "zone": f"Zone-{((i-1) // 25) + 1}",  # 4 zones of 25 spaces each
                "created_at": datetime.utcnow()
            })
        spaces_collection.insert_many(spaces)

# Models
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

class SpaceStatus(BaseModel):
    space_id: int
    is_occupied: bool

# UPI Configuration
UPI_ID = "parkingapp@upi"  # Replace with actual UPI ID
UPI_NAME = "Smart Parking"

def generate_upi_qr(amount: float, booking_id: str):
    """Generate UPI payment QR code"""
    upi_string = f"upi://pay?pa={UPI_ID}&pn={UPI_NAME}&am={amount}&cu=INR&tn=Parking Payment {booking_id}"
    
    qr = qrcode.QRCode(version=1, box_size=10, border=5)
    qr.add_data(upi_string)
    qr.make(fit=True)
    
    img = qr.make_image(fill_color="black", back_color="white")
    
    # Convert to base64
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

# Initialize spaces on startup
init_parking_spaces()

@app.get("/api/spaces")
async def get_parking_spaces():
    """Get all parking spaces with their status"""
    spaces = list(spaces_collection.find({}, {"_id": 0}).sort("space_id"))
    return {"spaces": spaces}

@app.get("/api/spaces/available")
async def get_available_spaces():
    """Get only available parking spaces"""
    available_spaces = list(spaces_collection.find({"is_occupied": False}, {"_id": 0}).sort("space_id"))
    return {"available_spaces": available_spaces}

@app.post("/api/booking/create")
async def create_booking(booking_request: BookingRequest):
    """Create a new parking booking"""
    # Check if space is available
    space = spaces_collection.find_one({"space_id": booking_request.space_id})
    if not space:
        raise HTTPException(status_code=404, detail="Parking space not found")
    
    if space["is_occupied"]:
        raise HTTPException(status_code=400, detail="Parking space is already occupied")
    
    # Generate booking ID
    booking_id = str(uuid.uuid4())[:8].upper()
    
    # Calculate amount (₹10 per hour)
    amount = booking_request.duration_hours * 10
    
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
    result = bookings_collection.insert_one(booking_data)
    
    # Generate UPI QR code
    upi_qr = generate_upi_qr(amount, booking_id)
    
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
async def verify_qr_code(qr_data: dict):
    """Verify QR code for parking owner"""
    try:
        # Parse QR data
        booking_info = qr_data.get("qr_content", {})
        
        if isinstance(booking_info, str):
            booking_info = json.loads(booking_info)
        
        booking_id = booking_info.get("booking_id")
        if not booking_id:
            raise HTTPException(status_code=400, detail="Invalid QR code")
        
        # Find booking
        booking = bookings_collection.find_one({"booking_id": booking_id})
        if not booking:
            raise HTTPException(status_code=404, detail="Booking not found")
        
        # Check if booking is valid and active
        if not booking["payment_confirmed"]:
            return {"valid": False, "message": "Payment not confirmed"}
        
        if datetime.utcnow() > booking["valid_until"]:
            return {"valid": False, "message": "Booking expired"}
        
        if not booking["is_active"]:
            return {"valid": False, "message": "Booking is inactive"}
        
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

@app.post("/api/spaces/release/{space_id}")
async def release_parking_space(space_id: int):
    """Release a parking space (for owner/admin use)"""
    # Mark space as available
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
    
    return {"success": True, "message": f"Space {space_id} released successfully"}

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