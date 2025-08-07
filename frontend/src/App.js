import React, { useState, useEffect } from 'react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from './components/ui/card';
import { Button } from './components/ui/button';
import { Input } from './components/ui/input';
import { Label } from './components/ui/label';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from './components/ui/dialog';
import { Badge } from './components/ui/badge';
import { Tabs, TabsContent, TabsList, TabsTrigger } from './components/ui/tabs';
import { Car, QrCode, MapPin, Clock, User, Phone, CreditCard, CheckCircle, AlertCircle } from 'lucide-react';
import './App.css';

const API_BASE_URL = process.env.REACT_APP_BACKEND_URL || 'http://localhost:8001';

function App() {
  const [spaces, setSpaces] = useState([]);
  const [selectedSpace, setSelectedSpace] = useState(null);
  const [activeBookings, setActiveBookings] = useState([]);
  const [showBookingForm, setShowBookingForm] = useState(false);
  const [showPayment, setShowPayment] = useState(false);
  const [showReceipt, setShowReceipt] = useState(false);
  const [bookingData, setBookingData] = useState(null);
  const [receiptData, setReceiptData] = useState(null);
  const [verificationResult, setVerificationResult] = useState(null);
  const [loading, setLoading] = useState(false);

  // Form states
  const [userName, setUserName] = useState('');
  const [phone, setPhone] = useState('');
  const [vehicleNumber, setVehicleNumber] = useState('');
  const [duration, setDuration] = useState(1);
  const [transactionId, setTransactionId] = useState('');
  const [qrContent, setQrContent] = useState('');

  // Fetch parking spaces
  const fetchSpaces = async () => {
    try {
      const response = await fetch(`${API_BASE_URL}/api/spaces`);
      const data = await response.json();
      setSpaces(data.spaces);
    } catch (error) {
      console.error('Error fetching spaces:', error);
    }
  };

  // Fetch active bookings
  const fetchActiveBookings = async () => {
    try {
      const response = await fetch(`${API_BASE_URL}/api/bookings/active`);
      const data = await response.json();
      setActiveBookings(data.active_bookings);
    } catch (error) {
      console.error('Error fetching bookings:', error);
    }
  };

  useEffect(() => {
    fetchSpaces();
    fetchActiveBookings();
    const interval = setInterval(() => {
      fetchSpaces();
      fetchActiveBookings();
    }, 30000); // Refresh every 30 seconds

    return () => clearInterval(interval);
  }, []);

  const handleSpaceClick = (space) => {
    if (!space.is_occupied) {
      setSelectedSpace(space);
      setShowBookingForm(true);
    }
  };

  const createBooking = async () => {
    if (!userName || !phone || !vehicleNumber) {
      alert('Please fill all required fields');
      return;
    }

    setLoading(true);
    try {
      const response = await fetch(`${API_BASE_URL}/api/booking/create`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          space_id: selectedSpace.space_id,
          user_name: userName,
          phone: phone,
          duration_hours: duration,
          vehicle_number: vehicleNumber
        })
      });

      const data = await response.json();
      if (response.ok) {
        setBookingData(data);
        setShowBookingForm(false);
        setShowPayment(true);
      } else {
        alert(data.detail || 'Error creating booking');
      }
    } catch (error) {
      console.error('Error creating booking:', error);
      alert('Error creating booking');
    } finally {
      setLoading(false);
    }
  };

  const confirmPayment = async () => {
    if (!transactionId) {
      alert('Please enter transaction ID');
      return;
    }

    setLoading(true);
    try {
      const response = await fetch(`${API_BASE_URL}/api/payment/confirm`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          booking_id: bookingData.booking_id,
          transaction_id: transactionId,
          payment_amount: bookingData.amount
        })
      });

      const data = await response.json();
      if (response.ok) {
        setReceiptData(data.receipt);
        setShowPayment(false);
        setShowReceipt(true);
        fetchSpaces(); // Refresh spaces
        fetchActiveBookings();
      } else {
        alert(data.detail || 'Error confirming payment');
      }
    } catch (error) {
      console.error('Error confirming payment:', error);
      alert('Error confirming payment');
    } finally {
      setLoading(false);
    }
  };

  const verifyQRCode = async () => {
    if (!qrContent) {
      alert('Please enter QR content to verify');
      return;
    }

    setLoading(true);
    try {
      let parsedContent = qrContent;
      try {
        parsedContent = JSON.parse(qrContent);
      } catch {
        // If not JSON, assume it's already an object or string
      }

      const response = await fetch(`${API_BASE_URL}/api/verify-qr`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          qr_content: parsedContent
        })
      });

      const data = await response.json();
      setVerificationResult(data);
    } catch (error) {
      console.error('Error verifying QR:', error);
      setVerificationResult({
        valid: false,
        message: 'Error verifying QR code'
      });
    } finally {
      setLoading(false);
    }
  };

  const resetBookingFlow = () => {
    setSelectedSpace(null);
    setShowBookingForm(false);
    setShowPayment(false);
    setShowReceipt(false);
    setBookingData(null);
    setReceiptData(null);
    setUserName('');
    setPhone('');
    setVehicleNumber('');
    setDuration(1);
    setTransactionId('');
  };

  const getSpaceColor = (space) => {
    return space.is_occupied ? 'bg-red-500 hover:bg-red-600' : 'bg-green-500 hover:bg-green-600';
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-100 to-slate-200">
      <div className="container mx-auto px-4 py-8">
        {/* Header */}
        <div className="text-center mb-8">
          <h1 className="text-4xl font-bold text-slate-800 mb-2 flex items-center justify-center gap-3">
            <Car className="w-8 h-8 text-blue-600" />
            Smart Parking
          </h1>
          <p className="text-slate-600">Find, book, and pay for parking spaces instantly</p>
        </div>

        <Tabs defaultValue="parking" className="w-full">
          <TabsList className="grid w-full grid-cols-3 mb-8">
            <TabsTrigger value="parking" className="flex items-center gap-2">
              <MapPin className="w-4 h-4" />
              Parking Spaces
            </TabsTrigger>
            <TabsTrigger value="bookings" className="flex items-center gap-2">
              <Clock className="w-4 h-4" />
              Active Bookings
            </TabsTrigger>
            <TabsTrigger value="verify" className="flex items-center gap-2">
              <QrCode className="w-4 h-4" />
              Verify QR
            </TabsTrigger>
          </TabsList>

          {/* Parking Spaces Tab */}
          <TabsContent value="parking">
            <Card className="shadow-lg">
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <MapPin className="w-5 h-5" />
                  Available Parking Spaces
                </CardTitle>
                <CardDescription>
                  Click on any available (green) space to book. Red spaces are occupied.
                </CardDescription>
              </CardHeader>
              <CardContent>
                <div className="grid grid-cols-10 gap-2 mb-6">
                  {spaces.map((space) => (
                    <Button
                      key={space.space_id}
                      variant="outline"
                      className={`aspect-square p-2 text-white font-bold transition-all duration-200 ${getSpaceColor(space)} ${
                        !space.is_occupied ? 'cursor-pointer' : 'cursor-not-allowed'
                      }`}
                      onClick={() => handleSpaceClick(space)}
                      disabled={space.is_occupied}
                    >
                      {space.space_id}
                    </Button>
                  ))}
                </div>
                
                <div className="flex items-center justify-center gap-6 text-sm">
                  <div className="flex items-center gap-2">
                    <div className="w-4 h-4 bg-green-500 rounded"></div>
                    <span>Available</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <div className="w-4 h-4 bg-red-500 rounded"></div>
                    <span>Occupied</span>
                  </div>
                </div>
              </CardContent>
            </Card>
          </TabsContent>

          {/* Active Bookings Tab */}
          <TabsContent value="bookings">
            <Card className="shadow-lg">
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <Clock className="w-5 h-5" />
                  Active Bookings
                </CardTitle>
                <CardDescription>
                  Currently active parking sessions
                </CardDescription>
              </CardHeader>
              <CardContent>
                {activeBookings.length === 0 ? (
                  <p className="text-center text-slate-500 py-8">No active bookings</p>
                ) : (
                  <div className="space-y-4">
                    {activeBookings.map((booking) => (
                      <Card key={booking.booking_id} className="border-l-4 border-blue-500">
                        <CardContent className="p-4">
                          <div className="flex justify-between items-start">
                            <div>
                              <div className="flex items-center gap-2 mb-2">
                                <Badge variant="secondary">Space {booking.space_id}</Badge>
                                <Badge variant="outline">₹{booking.amount_paid}</Badge>
                              </div>
                              <p className="text-sm text-slate-600">
                                {booking.user_name} • {booking.vehicle_number}
                              </p>
                              <p className="text-xs text-slate-500">
                                Valid until: {new Date(booking.valid_until).toLocaleString()}
                              </p>
                            </div>
                            <Badge variant="default">
                              {booking.duration_hours}h
                            </Badge>
                          </div>
                        </CardContent>
                      </Card>
                    ))}
                  </div>
                )}
              </CardContent>
            </Card>
          </TabsContent>

          {/* Verify QR Tab */}
          <TabsContent value="verify">
            <Card className="shadow-lg">
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <QrCode className="w-5 h-5" />
                  Verify Parking QR Code
                </CardTitle>
                <CardDescription>
                  Scan or enter QR code content to verify parking receipt
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                <div>
                  <Label htmlFor="qr-content">QR Code Content</Label>
                  <Input
                    id="qr-content"
                    placeholder="Paste QR code content here..."
                    value={qrContent}
                    onChange={(e) => setQrContent(e.target.value)}
                  />
                </div>
                <Button onClick={verifyQRCode} disabled={loading} className="w-full">
                  {loading ? 'Verifying...' : 'Verify QR Code'}
                </Button>

                {verificationResult && (
                  <Card className={verificationResult.valid ? 'border-green-500' : 'border-red-500'}>
                    <CardContent className="p-4">
                      <div className="flex items-center gap-2 mb-2">
                        {verificationResult.valid ? (
                          <CheckCircle className="w-5 h-5 text-green-500" />
                        ) : (
                          <AlertCircle className="w-5 h-5 text-red-500" />
                        )}
                        <span className={verificationResult.valid ? 'text-green-700' : 'text-red-700'}>
                          {verificationResult.message}
                        </span>
                      </div>
                      {verificationResult.valid && verificationResult.booking_details && (
                        <div className="text-sm text-slate-600 space-y-1">
                          <p>Booking ID: {verificationResult.booking_details.booking_id}</p>
                          <p>Space: {verificationResult.booking_details.space_id}</p>
                          <p>Vehicle: {verificationResult.booking_details.vehicle_number}</p>
                          <p>Amount: ₹{verificationResult.booking_details.amount_paid}</p>
                          <p>Hours Remaining: {Math.ceil(verificationResult.booking_details.hours_remaining)}</p>
                        </div>
                      )}
                    </CardContent>
                  </Card>
                )}
              </CardContent>
            </Card>
          </TabsContent>
        </Tabs>

        {/* Booking Form Dialog */}
        <Dialog open={showBookingForm} onOpenChange={setShowBookingForm}>
          <DialogContent className="sm:max-w-md">
            <DialogHeader>
              <DialogTitle>Book Parking Space {selectedSpace?.space_id}</DialogTitle>
              <DialogDescription>
                Fill in your details to reserve this parking space
              </DialogDescription>
            </DialogHeader>
            <div className="space-y-4">
              <div>
                <Label htmlFor="user-name">Full Name *</Label>
                <Input
                  id="user-name"
                  value={userName}
                  onChange={(e) => setUserName(e.target.value)}
                  placeholder="Enter your name"
                />
              </div>
              <div>
                <Label htmlFor="phone">Phone Number *</Label>
                <Input
                  id="phone"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="Enter phone number"
                />
              </div>
              <div>
                <Label htmlFor="vehicle">Vehicle Number *</Label>
                <Input
                  id="vehicle"
                  value={vehicleNumber}
                  onChange={(e) => setVehicleNumber(e.target.value.toUpperCase())}
                  placeholder="e.g., MH01AB1234"
                />
              </div>
              <div>
                <Label htmlFor="duration">Duration (Hours)</Label>
                <Input
                  id="duration"
                  type="number"
                  min="1"
                  max="12"
                  value={duration}
                  onChange={(e) => setDuration(parseInt(e.target.value))}
                />
                <p className="text-sm text-slate-500 mt-1">₹10 per hour</p>
              </div>
              <div className="flex gap-2">
                <Button onClick={resetBookingFlow} variant="outline" className="flex-1">
                  Cancel
                </Button>
                <Button onClick={createBooking} disabled={loading} className="flex-1">
                  {loading ? 'Creating...' : `Book for ₹${duration * 10}`}
                </Button>
              </div>
            </div>
          </DialogContent>
        </Dialog>

        {/* Payment Dialog */}
        <Dialog open={showPayment} onOpenChange={setShowPayment}>
          <DialogContent className="sm:max-w-md">
            <DialogHeader>
              <DialogTitle>Complete Payment</DialogTitle>
              <DialogDescription>
                Pay ₹{bookingData?.amount} for {duration} hours parking
              </DialogDescription>
            </DialogHeader>
            <div className="space-y-4">
              <div className="text-center">
                <p className="text-sm text-slate-600 mb-2">Scan QR Code to pay</p>
                {bookingData?.upi_qr_code && (
                  <img 
                    src={bookingData.upi_qr_code} 
                    alt="UPI QR Code" 
                    className="mx-auto w-48 h-48 border rounded"
                  />
                )}
                <p className="text-sm text-slate-600 mt-2">
                  Or pay to UPI ID: <strong>{bookingData?.upi_id}</strong>
                </p>
              </div>
              <div>
                <Label htmlFor="transaction-id">Transaction ID *</Label>
                <Input
                  id="transaction-id"
                  value={transactionId}
                  onChange={(e) => setTransactionId(e.target.value)}
                  placeholder="Enter UPI transaction ID"
                />
              </div>
              <div className="flex gap-2">
                <Button onClick={resetBookingFlow} variant="outline" className="flex-1">
                  Cancel
                </Button>
                <Button onClick={confirmPayment} disabled={loading} className="flex-1">
                  {loading ? 'Confirming...' : 'Confirm Payment'}
                </Button>
              </div>
            </div>
          </DialogContent>
        </Dialog>

        {/* Receipt Dialog */}
        <Dialog open={showReceipt} onOpenChange={setShowReceipt}>
          <DialogContent className="sm:max-w-md">
            <DialogHeader>
              <DialogTitle className="text-green-600">Payment Successful!</DialogTitle>
              <DialogDescription>
                Your parking space has been booked
              </DialogDescription>
            </DialogHeader>
            <div className="space-y-4">
              {receiptData && (
                <>
                  <div className="text-center space-y-2">
                    <div className="text-2xl font-bold text-green-600">✓</div>
                    <h3 className="font-semibold">Booking Confirmed</h3>
                    <Badge variant="secondary" className="text-lg px-3 py-1">
                      Space {receiptData.space_id}
                    </Badge>
                  </div>
                  
                  <div className="space-y-2 text-sm">
                    <div className="flex justify-between">
                      <span>Booking ID:</span>
                      <span className="font-mono">{receiptData.booking_id}</span>
                    </div>
                    <div className="flex justify-between">
                      <span>Vehicle:</span>
                      <span>{receiptData.vehicle_number}</span>
                    </div>
                    <div className="flex justify-between">
                      <span>Duration:</span>
                      <span>{receiptData.duration_hours} hours</span>
                    </div>
                    <div className="flex justify-between">
                      <span>Amount:</span>
                      <span>₹{receiptData.amount_paid}</span>
                    </div>
                    <div className="flex justify-between">
                      <span>Valid Until:</span>
                      <span>{new Date(receiptData.valid_until).toLocaleString()}</span>
                    </div>
                  </div>

                  <div className="text-center">
                    <p className="text-sm text-slate-600 mb-2">Show this QR code for verification</p>
                    <img 
                      src={receiptData.receipt_qr_code} 
                      alt="Receipt QR Code" 
                      className="mx-auto w-32 h-32 border rounded"
                    />
                  </div>

                  <Button onClick={resetBookingFlow} className="w-full">
                    Book Another Space
                  </Button>
                </>
              )}
            </div>
          </DialogContent>
        </Dialog>
      </div>
    </div>
  );
}

export default App;