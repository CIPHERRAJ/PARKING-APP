import requests
import sys
import json
from datetime import datetime

class SmartParkingAPITester:
    def __init__(self, base_url="https://4b645cd6-f1d5-4000-9497-5eff2d1e8785.preview.emergentagent.com"):
        self.base_url = base_url
        self.tests_run = 0
        self.tests_passed = 0
        self.booking_id = None
        self.space_id = None
        # Authentication tokens for different roles
        self.admin_token = None
        self.operator_token = None
        self.attendant_token = None

    def run_test(self, name, method, endpoint, expected_status, data=None, headers=None, token=None):
        """Run a single API test"""
        url = f"{self.base_url}/{endpoint}"
        if headers is None:
            headers = {'Content-Type': 'application/json'}
        
        # Add authorization header if token provided
        if token:
            headers['Authorization'] = f'Bearer {token}'

        self.tests_run += 1
        print(f"\n🔍 Testing {name}...")
        print(f"   URL: {url}")
        if token:
            print(f"   Using token: {token[:20]}...")
        
        try:
            if method == 'GET':
                response = requests.get(url, headers=headers, timeout=10)
            elif method == 'POST':
                response = requests.post(url, json=data, headers=headers, timeout=10)
            elif method == 'PUT':
                response = requests.put(url, json=data, headers=headers, timeout=10)
            elif method == 'DELETE':
                response = requests.delete(url, headers=headers, timeout=10)

            print(f"   Status Code: {response.status_code}")
            
            success = response.status_code == expected_status
            if success:
                self.tests_passed += 1
                print(f"✅ Passed - Status: {response.status_code}")
                try:
                    response_data = response.json()
                    print(f"   Response: {json.dumps(response_data, indent=2)[:200]}...")
                    return True, response_data
                except:
                    return True, {}
            else:
                print(f"❌ Failed - Expected {expected_status}, got {response.status_code}")
                try:
                    error_data = response.json()
                    print(f"   Error: {error_data}")
                except:
                    print(f"   Error: {response.text}")
                return False, {}

        except Exception as e:
            print(f"❌ Failed - Error: {str(e)}")
            return False, {}

    def test_root_endpoint(self):
        """Test root endpoint"""
        return self.run_test("Root Endpoint", "GET", "", 200)

    def test_get_spaces(self):
        """Test getting all parking spaces"""
        success, response = self.run_test("Get All Spaces", "GET", "api/spaces", 200)
        if success and 'spaces' in response:
            spaces = response['spaces']
            print(f"   Found {len(spaces)} parking spaces")
            if len(spaces) == 100:
                print("✅ Correct number of spaces (100)")
                # Find an available space for booking test
                for space in spaces:
                    if not space.get('is_occupied', True):
                        self.space_id = space['space_id']
                        print(f"   Selected space {self.space_id} for booking test")
                        break
            else:
                print(f"❌ Expected 100 spaces, found {len(spaces)}")
        return success, response

    def test_get_available_spaces(self):
        """Test getting available spaces"""
        return self.run_test("Get Available Spaces", "GET", "api/spaces/available", 200)

    def test_create_booking(self):
        """Test creating a booking"""
        if not self.space_id:
            print("❌ No available space found for booking test")
            return False, {}
            
        booking_data = {
            "space_id": self.space_id,
            "user_name": "Test User",
            "phone": "9876543210",
            "duration_hours": 2,
            "vehicle_number": "MH01AB1234"
        }
        
        success, response = self.run_test(
            "Create Booking", 
            "POST", 
            "api/booking/create", 
            200, 
            data=booking_data
        )
        
        if success and 'booking_id' in response:
            self.booking_id = response['booking_id']
            print(f"   Created booking: {self.booking_id}")
            print(f"   Amount: ₹{response.get('amount', 'N/A')}")
            print(f"   UPI ID: {response.get('upi_id', 'N/A')}")
            if 'upi_qr_code' in response:
                print("✅ UPI QR code generated")
            else:
                print("❌ UPI QR code missing")
        
        return success, response

    def test_confirm_payment(self):
        """Test payment confirmation"""
        if not self.booking_id:
            print("❌ No booking ID available for payment test")
            return False, {}
            
        payment_data = {
            "booking_id": self.booking_id,
            "transaction_id": f"TXN{datetime.now().strftime('%Y%m%d%H%M%S')}",
            "payment_amount": 20.0
        }
        
        success, response = self.run_test(
            "Confirm Payment", 
            "POST", 
            "api/payment/confirm", 
            200, 
            data=payment_data
        )
        
        if success and 'receipt' in response:
            receipt = response['receipt']
            print(f"   Receipt generated for booking: {receipt.get('booking_id')}")
            print(f"   Space: {receipt.get('space_id')}")
            print(f"   Vehicle: {receipt.get('vehicle_number')}")
            if 'receipt_qr_code' in receipt:
                print("✅ Receipt QR code generated")
            else:
                print("❌ Receipt QR code missing")
        
        return success, response

    def test_get_active_bookings(self):
        """Test getting active bookings"""
        success, response = self.run_test("Get Active Bookings", "GET", "api/bookings/active", 200)
        if success and 'active_bookings' in response:
            bookings = response['active_bookings']
            print(f"   Found {len(bookings)} active bookings")
        return success, response

    def test_verify_qr(self):
        """Test QR code verification"""
        if not self.booking_id:
            print("❌ No booking ID available for QR verification test")
            return False, {}
            
        # Create sample QR content
        qr_content = {
            "booking_id": self.booking_id,
            "space_id": self.space_id,
            "vehicle_number": "MH01AB1234",
            "valid_until": (datetime.utcnow().isoformat()),
            "amount_paid": 20
        }
        
        verify_data = {
            "qr_content": qr_content
        }
        
        return self.run_test(
            "Verify QR Code", 
            "POST", 
            "api/verify-qr", 
            200, 
            data=verify_data
        )

    def test_invalid_space_booking(self):
        """Test booking invalid space"""
        booking_data = {
            "space_id": 999,  # Invalid space
            "user_name": "Test User",
            "phone": "9876543210",
            "duration_hours": 2,
            "vehicle_number": "MH01AB1234"
        }
        
        return self.run_test(
            "Invalid Space Booking", 
            "POST", 
            "api/booking/create", 
            404, 
            data=booking_data
        )

    def test_invalid_payment_confirmation(self):
        """Test invalid payment confirmation"""
        payment_data = {
            "booking_id": "INVALID123",
            "transaction_id": "TXN123456789",
            "payment_amount": 20.0
        }
        
        return self.run_test(
            "Invalid Payment Confirmation", 
            "POST", 
            "api/payment/confirm", 
            404, 
            data=payment_data
        )

def main():
    print("🚗 Smart Parking API Testing Suite")
    print("=" * 50)
    
    tester = SmartParkingAPITester()
    
    # Test sequence
    tests = [
        tester.test_root_endpoint,
        tester.test_get_spaces,
        tester.test_get_available_spaces,
        tester.test_create_booking,
        tester.test_confirm_payment,
        tester.test_get_active_bookings,
        tester.test_verify_qr,
        tester.test_invalid_space_booking,
        tester.test_invalid_payment_confirmation
    ]
    
    for test in tests:
        try:
            test()
        except Exception as e:
            print(f"❌ Test failed with exception: {str(e)}")
            tester.tests_run += 1
    
    # Print final results
    print("\n" + "=" * 50)
    print(f"📊 Test Results: {tester.tests_passed}/{tester.tests_run} tests passed")
    
    if tester.tests_passed == tester.tests_run:
        print("🎉 All tests passed! Backend API is working correctly.")
        return 0
    else:
        print(f"⚠️  {tester.tests_run - tester.tests_passed} tests failed.")
        return 1

if __name__ == "__main__":
    sys.exit(main())