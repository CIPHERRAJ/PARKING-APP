import React, { useState, useEffect } from 'react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from './components/ui/card';
import { Button } from './components/ui/button';
import { Input } from './components/ui/input';
import { Label } from './components/ui/label';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from './components/ui/dialog';
import { Badge } from './components/ui/badge';
import { Tabs, TabsContent, TabsList, TabsTrigger } from './components/ui/tabs';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from './components/ui/select';
import { 
  Car, QrCode, MapPin, Clock, User, Phone, CreditCard, CheckCircle, AlertCircle, 
  Shield, Settings, BarChart3, Users, Eye, EyeOff, LogOut, UserCheck, Wrench
} from 'lucide-react';
import './App.css';

const API_BASE_URL = process.env.REACT_APP_BACKEND_URL || 'http://localhost:8001';

function App() {
  // Authentication state
  const [isAuthenticated, setIsAuthenticated] = useState(false);
  const [currentUser, setCurrentUser] = useState(null);
  const [token, setToken] = useState(localStorage.getItem('parking_token'));
  const [loginCredentials, setLoginCredentials] = useState({ username: '', password: '' });
  const [showPassword, setShowPassword] = useState(false);
  const [loginError, setLoginError] = useState('');

  // Application state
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

  // Admin dashboard state
  const [dashboardStats, setDashboardStats] = useState({});
  const [allBookings, setAllBookings] = useState([]);
  const [allUsers, setAllUsers] = useState([]);
  const [analytics, setAnalytics] = useState({ recent_activities: [], weekly_stats: {} });
  const [newUser, setNewUser] = useState({ username: '', password: '', role: 'attendant', full_name: '', email: '' });
  const [selectedSpaceForEdit, setSelectedSpaceForEdit] = useState(null);
  const [spaceEditData, setSpaceEditData] = useState({ maintenance_status: 'active', hourly_rate: 10.0, zone: '' });

  // Form states
  const [userName, setUserName] = useState('');
  const [phone, setPhone] = useState('');
  const [vehicleNumber, setVehicleNumber] = useState('');
  const [duration, setDuration] = useState(1);
  const [transactionId, setTransactionId] = useState('');
  const [qrContent, setQrContent] = useState('');

  // Check authentication on load
  useEffect(() => {
    if (token) {
      fetchCurrentUser();
    }
  }, [token]);

  // API Helper with auth
  const apiCall = async (endpoint, options = {}) => {
    const config = {
      ...options,
      headers: {
        'Content-Type': 'application/json',
        ...(token && { 'Authorization': `Bearer ${token}` }),
        ...options.headers
      }
    };
    
    const response = await fetch(`${API_BASE_URL}${endpoint}`, config);
    
    if (response.status === 401) {
      logout();
      return null;
    }
    
    return response;
  };

  // Authentication functions
  const login = async () => {
    try {
      setLoading(true);
      setLoginError('');
      
      const response = await fetch(`${API_BASE_URL}/api/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(loginCredentials)
      });

      if (response.ok) {
        const data = await response.json();
        setToken(data.access_token);
        setCurrentUser(data.user);
        setIsAuthenticated(true);
        localStorage.setItem('parking_token', data.access_token);
        setLoginCredentials({ username: '', password: '' });
      } else {
        const error = await response.json();
        setLoginError(error.detail || 'Login failed');
      }
    } catch (error) {
      setLoginError('Network error. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  const fetchCurrentUser = async () => {
    try {
      const response = await apiCall('/api/auth/me');
      if (response && response.ok) {
        const userData = await response.json();
        setCurrentUser(userData);
        setIsAuthenticated(true);
      }
    } catch (error) {
      console.error('Error fetching user:', error);
      logout();
    }
  };

  const logout = () => {
    setToken(null);
    setCurrentUser(null);
    setIsAuthenticated(false);
    localStorage.removeItem('parking_token');
    setLoginCredentials({ username: '', password: '' });
  };

  // Admin functions
  const fetchDashboardStats = async () => {
    try {
      const response = await apiCall('/api/admin/dashboard/stats');
      if (response && response.ok) {
        const data = await response.json();
        setDashboardStats(data);
      }
    } catch (error) {
      console.error('Error fetching dashboard stats:', error);
    }
  };

  const fetchAllBookings = async () => {
    try {
      const response = await apiCall('/api/admin/bookings');
      if (response && response.ok) {
        const data = await response.json();
        setAllBookings(data.bookings);
      }
    } catch (error) {
      console.error('Error fetching bookings:', error);
    }
  };

  const fetchAllUsers = async () => {
    try {
      const response = await apiCall('/api/admin/users');
      if (response && response.ok) {
        const data = await response.json();
        setAllUsers(data.users);
      }
    } catch (error) {
      console.error('Error fetching users:', error);
    }
  };

  const fetchAnalytics = async () => {
    try {
      const response = await apiCall('/api/admin/analytics');
      if (response && response.ok) {
        const data = await response.json();
        setAnalytics(data);
      }
    } catch (error) {
      console.error('Error fetching analytics:', error);
    }
  };

  const createUser = async () => {
    try {
      setLoading(true);
      const response = await apiCall('/api/admin/users', {
        method: 'POST',
        body: JSON.stringify(newUser)
      });

      if (response && response.ok) {
        alert('User created successfully');
        setNewUser({ username: '', password: '', role: 'attendant', full_name: '', email: '' });
        fetchAllUsers();
      } else {
        const error = await response.json();
        alert(error.detail || 'Error creating user');
      }
    } catch (error) {
      alert('Error creating user');
    } finally {
      setLoading(false);
    }
  };

  const updateSpace = async () => {
    try {
      setLoading(true);
      const response = await apiCall(`/api/admin/spaces/${selectedSpaceForEdit}`, {
        method: 'PUT',
        body: JSON.stringify(spaceEditData)
      });

      if (response && response.ok) {
        alert('Space updated successfully');
        setSelectedSpaceForEdit(null);
        fetchSpaces();
      } else {
        const error = await response.json();
        alert(error.detail || 'Error updating space');
      }
    } catch (error) {
      alert('Error updating space');
    } finally {
      setLoading(false);
    }
  };

  const releaseSpace = async (spaceId) => {
    try {
      const response = await apiCall(`/api/admin/spaces/${spaceId}/release`, {
        method: 'POST'
      });

      if (response && response.ok) {
        alert(`Space ${spaceId} released successfully`);
        fetchSpaces();
        fetchActiveBookings();
      } else {
        const error = await response.json();
        alert(error.detail || 'Error releasing space');
      }
    } catch (error) {
      alert('Error releasing space');
    }
  };

  // Original customer functions
  const fetchSpaces = async () => {
    try {
      const response = await fetch(`${API_BASE_URL}/api/spaces`);
      const data = await response.json();
      setSpaces(data.spaces);
    } catch (error) {
      console.error('Error fetching spaces:', error);
    }
  };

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
    }, 30000);

    return () => clearInterval(interval);
  }, []);

  useEffect(() => {
    if (isAuthenticated && currentUser && ['admin', 'operator'].includes(currentUser.role)) {
      fetchDashboardStats();
      fetchAllBookings();
      if (currentUser.role === 'admin') {
        fetchAllUsers();
        fetchAnalytics();
      }
    }
  }, [isAuthenticated, currentUser]);

  // Original booking functions (unchanged)
  const handleSpaceClick = (space) => {
    if (!space.is_occupied && space.maintenance_status === 'active') {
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
        headers: { 'Content-Type': 'application/json' },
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
        headers: { 'Content-Type': 'application/json' },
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
        fetchSpaces();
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

      const response = await apiCall('/api/verify-qr', {
        method: 'POST',
        body: JSON.stringify({ qr_content: parsedContent })
      });

      if (response) {
        const data = await response.json();
        setVerificationResult(data);
      }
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
    if (space.maintenance_status === 'maintenance') return 'bg-yellow-500 hover:bg-yellow-600';
    if (space.maintenance_status === 'disabled') return 'bg-gray-500 hover:bg-gray-600';
    return space.is_occupied ? 'bg-red-500 hover:bg-red-600' : 'bg-green-500 hover:bg-green-600';
  };

  const canAccessAdmin = () => {
    return currentUser && ['admin', 'operator'].includes(currentUser.role);
  };

  const isAdmin = () => {
    return currentUser && currentUser.role === 'admin';
  };

  // Login Screen
  if (!isAuthenticated) {
    return (
      <div className="min-h-screen bg-gradient-to-br from-slate-100 to-slate-200 flex items-center justify-center p-4">
        <Card className="w-full max-w-md shadow-xl">
          <CardHeader className="text-center">
            <div className="flex items-center justify-center mb-4">
              <Car className="w-8 h-8 text-blue-600 mr-2" />
              <CardTitle className="text-2xl">Smart Parking</CardTitle>
            </div>
            <CardDescription>
              Sign in to access the parking management system
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div>
              <Label htmlFor="username">Username</Label>
              <Input
                id="username"
                value={loginCredentials.username}
                onChange={(e) => setLoginCredentials({...loginCredentials, username: e.target.value})}
                placeholder="Enter username"
              />
            </div>
            <div>
              <Label htmlFor="password">Password</Label>
              <div className="relative">
                <Input
                  id="password"
                  type={showPassword ? "text" : "password"}
                  value={loginCredentials.password}
                  onChange={(e) => setLoginCredentials({...loginCredentials, password: e.target.value})}
                  placeholder="Enter password"
                />
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  className="absolute right-0 top-0 h-full px-3"
                  onClick={() => setShowPassword(!showPassword)}
                >
                  {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </Button>
              </div>
            </div>
            {loginError && (
              <div className="text-red-500 text-sm text-center">{loginError}</div>
            )}
            <Button 
              onClick={login} 
              disabled={loading || !loginCredentials.username || !loginCredentials.password}
              className="w-full"
            >
              {loading ? 'Signing in...' : 'Sign In'}
            </Button>
            <div className="text-xs text-gray-500 text-center space-y-1">
              <p><strong>Demo Accounts:</strong></p>
              <p>Admin: admin/admin123</p>
              <p>Operator: operator1/operator123</p>
              <p>Attendant: attendant1/attendant123</p>
            </div>
          </CardContent>
        </Card>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-100 to-slate-200">
      <div className="container mx-auto px-4 py-8">
        {/* Header */}
        <div className="flex justify-between items-center mb-8">
          <div className="text-center flex-1">
            <h1 className="text-4xl font-bold text-slate-800 mb-2 flex items-center justify-center gap-3">
              <Car className="w-8 h-8 text-blue-600" />
              Smart Parking
              {currentUser && (
                <Badge variant="outline" className="ml-2">
                  {currentUser.role.toUpperCase()}
                </Badge>
              )}
            </h1>
            <p className="text-slate-600">Find, book, and pay for parking spaces instantly</p>
          </div>
          <div className="flex items-center gap-4">
            <div className="text-right">
              <p className="text-sm text-slate-600">Welcome, {currentUser?.full_name}</p>
              <p className="text-xs text-slate-500">{currentUser?.email}</p>
            </div>
            <Button onClick={logout} variant="outline" size="sm">
              <LogOut className="w-4 h-4 mr-2" />
              Logout
            </Button>
          </div>
        </div>

        <Tabs defaultValue={canAccessAdmin() ? "admin" : "parking"} className="w-full">
          <TabsList className={`grid w-full ${canAccessAdmin() ? 'grid-cols-5' : 'grid-cols-3'} mb-8`}>
            {canAccessAdmin() && (
              <TabsTrigger value="admin" className="flex items-center gap-2">
                <Shield className="w-4 h-4" />
                Dashboard
              </TabsTrigger>
            )}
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
            {isAdmin() && (
              <TabsTrigger value="users" className="flex items-center gap-2">
                <Users className="w-4 h-4" />
                Users
              </TabsTrigger>
            )}
          </TabsList>

          {/* Admin Dashboard Tab */}
          {canAccessAdmin() && (
            <TabsContent value="admin" className="space-y-6">
              {/* Stats Cards */}
              <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                <Card>
                  <CardContent className="p-4">
                    <div className="flex items-center justify-between">
                      <div>
                        <p className="text-sm text-muted-foreground">Total Spaces</p>
                        <p className="text-2xl font-bold">{dashboardStats.total_spaces || 0}</p>
                      </div>
                      <MapPin className="w-8 h-8 text-blue-500" />
                    </div>
                  </CardContent>
                </Card>
                <Card>
                  <CardContent className="p-4">
                    <div className="flex items-center justify-between">
                      <div>
                        <p className="text-sm text-muted-foreground">Occupied</p>
                        <p className="text-2xl font-bold text-red-600">{dashboardStats.occupied_spaces || 0}</p>
                      </div>
                      <Car className="w-8 h-8 text-red-500" />
                    </div>
                  </CardContent>
                </Card>
                <Card>
                  <CardContent className="p-4">
                    <div className="flex items-center justify-between">
                      <div>
                        <p className="text-sm text-muted-foreground">Available</p>
                        <p className="text-2xl font-bold text-green-600">{dashboardStats.available_spaces || 0}</p>
                      </div>
                      <CheckCircle className="w-8 h-8 text-green-500" />
                    </div>
                  </CardContent>
                </Card>
                <Card>
                  <CardContent className="p-4">
                    <div className="flex items-center justify-between">
                      <div>
                        <p className="text-sm text-muted-foreground">Today Revenue</p>
                        <p className="text-2xl font-bold text-blue-600">₹{dashboardStats.today_revenue || 0}</p>
                      </div>
                      <CreditCard className="w-8 h-8 text-blue-500" />
                    </div>
                  </CardContent>
                </Card>
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                {/* Space Management */}
                <Card>
                  <CardHeader>
                    <CardTitle className="flex items-center gap-2">
                      <Settings className="w-5 h-5" />
                      Space Management
                    </CardTitle>
                    <CardDescription>Configure parking spaces</CardDescription>
                  </CardHeader>
                  <CardContent className="space-y-4">
                    <div>
                      <Label>Select Space to Edit</Label>
                      <Select value={selectedSpaceForEdit || ""} onValueChange={setSelectedSpaceForEdit}>
                        <SelectTrigger>
                          <SelectValue placeholder="Choose a space" />
                        </SelectTrigger>
                        <SelectContent>
                          {spaces.map(space => (
                            <SelectItem key={space.space_id} value={space.space_id.toString()}>
                              Space {space.space_id} - {space.zone} - ₹{space.hourly_rate}/hr
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>
                    
                    {selectedSpaceForEdit && (
                      <div className="space-y-3">
                        <div>
                          <Label>Maintenance Status</Label>
                          <Select value={spaceEditData.maintenance_status} onValueChange={(value) => setSpaceEditData({...spaceEditData, maintenance_status: value})}>
                            <SelectTrigger>
                              <SelectValue />
                            </SelectTrigger>
                            <SelectContent>
                              <SelectItem value="active">Active</SelectItem>
                              <SelectItem value="maintenance">Maintenance</SelectItem>
                              <SelectItem value="disabled">Disabled</SelectItem>
                            </SelectContent>
                          </Select>
                        </div>
                        <div>
                          <Label>Hourly Rate (₹)</Label>
                          <Input
                            type="number"
                            value={spaceEditData.hourly_rate}
                            onChange={(e) => setSpaceEditData({...spaceEditData, hourly_rate: parseFloat(e.target.value)})}
                          />
                        </div>
                        <div className="flex gap-2">
                          <Button onClick={updateSpace} disabled={loading}>
                            <Wrench className="w-4 h-4 mr-2" />
                            Update Space
                          </Button>
                          <Button onClick={() => releaseSpace(parseInt(selectedSpaceForEdit))} variant="outline">
                            Release Space
                          </Button>
                        </div>
                      </div>
                    )}
                  </CardContent>
                </Card>

                {/* Recent Bookings */}
                <Card>
                  <CardHeader>
                    <CardTitle className="flex items-center gap-2">
                      <BarChart3 className="w-5 h-5" />
                      Recent Bookings
                    </CardTitle>
                  </CardHeader>
                  <CardContent>
                    <div className="space-y-3 max-h-64 overflow-y-auto">
                      {allBookings.slice(0, 5).map((booking) => (
                        <div key={booking.booking_id} className="flex justify-between items-center p-2 border rounded">
                          <div>
                            <p className="font-medium">{booking.user_name}</p>
                            <p className="text-sm text-gray-600">Space {booking.space_id} - {booking.vehicle_number}</p>
                          </div>
                          <div className="text-right">
                            <p className="font-medium">₹{booking.amount_paid}</p>
                            <Badge variant={booking.payment_confirmed ? "default" : "outline"}>
                              {booking.payment_confirmed ? "Paid" : "Pending"}
                            </Badge>
                          </div>
                        </div>
                      ))}
                    </div>
                  </CardContent>
                </Card>
              </div>
            </TabsContent>
          )}

          {/* User Management Tab (Admin Only) */}
          {isAdmin() && (
            <TabsContent value="users" className="space-y-6">
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                {/* Create User */}
                <Card>
                  <CardHeader>
                    <CardTitle className="flex items-center gap-2">
                      <UserCheck className="w-5 h-5" />
                      Create New User
                    </CardTitle>
                  </CardHeader>
                  <CardContent className="space-y-4">
                    <div>
                      <Label>Username</Label>
                      <Input
                        value={newUser.username}
                        onChange={(e) => setNewUser({...newUser, username: e.target.value})}
                        placeholder="Enter username"
                      />
                    </div>
                    <div>
                      <Label>Password</Label>
                      <Input
                        type="password"
                        value={newUser.password}
                        onChange={(e) => setNewUser({...newUser, password: e.target.value})}
                        placeholder="Enter password"
                      />
                    </div>
                    <div>
                      <Label>Full Name</Label>
                      <Input
                        value={newUser.full_name}
                        onChange={(e) => setNewUser({...newUser, full_name: e.target.value})}
                        placeholder="Enter full name"
                      />
                    </div>
                    <div>
                      <Label>Email</Label>
                      <Input
                        type="email"
                        value={newUser.email}
                        onChange={(e) => setNewUser({...newUser, email: e.target.value})}
                        placeholder="Enter email"
                      />
                    </div>
                    <div>
                      <Label>Role</Label>
                      <Select value={newUser.role} onValueChange={(value) => setNewUser({...newUser, role: value})}>
                        <SelectTrigger>
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="admin">Admin</SelectItem>
                          <SelectItem value="operator">Operator</SelectItem>
                          <SelectItem value="attendant">Attendant</SelectItem>
                        </SelectContent>
                      </Select>
                    </div>
                    <Button onClick={createUser} disabled={loading} className="w-full">
                      Create User
                    </Button>
                  </CardContent>
                </Card>

                {/* User List */}
                <Card>
                  <CardHeader>
                    <CardTitle className="flex items-center gap-2">
                      <Users className="w-5 h-5" />
                      System Users
                    </CardTitle>
                  </CardHeader>
                  <CardContent>
                    <div className="space-y-3 max-h-96 overflow-y-auto">
                      {allUsers.map((user) => (
                        <div key={user.username} className="flex justify-between items-center p-3 border rounded">
                          <div>
                            <p className="font-medium">{user.full_name}</p>
                            <p className="text-sm text-gray-600">@{user.username}</p>
                            <p className="text-xs text-gray-500">{user.email}</p>
                          </div>
                          <div className="text-right">
                            <Badge variant={user.role === 'admin' ? 'default' : user.role === 'operator' ? 'secondary' : 'outline'}>
                              {user.role.toUpperCase()}
                            </Badge>
                            <p className="text-xs text-gray-500 mt-1">
                              {user.is_active ? 'Active' : 'Inactive'}
                            </p>
                          </div>
                        </div>
                      ))}
                    </div>
                  </CardContent>
                </Card>
              </div>
            </TabsContent>
          )}

          {/* Original Tabs (unchanged) */}
          <TabsContent value="parking">
            <Card className="shadow-lg">
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <MapPin className="w-5 h-5" />
                  Available Parking Spaces
                </CardTitle>
                <CardDescription>
                  Click on any available (green) space to book. Red = occupied, Yellow = maintenance.
                </CardDescription>
              </CardHeader>
              <CardContent>
                <div className="grid grid-cols-10 gap-2 mb-6">
                  {spaces.map((space) => (
                    <Button
                      key={space.space_id}
                      variant="outline"
                      className={`aspect-square p-2 text-white font-bold transition-all duration-200 ${getSpaceColor(space)} ${
                        !space.is_occupied && space.maintenance_status === 'active' ? 'cursor-pointer' : 'cursor-not-allowed'
                      }`}
                      onClick={() => handleSpaceClick(space)}
                      disabled={space.is_occupied || space.maintenance_status !== 'active'}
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
                  <div className="flex items-center gap-2">
                    <div className="w-4 h-4 bg-yellow-500 rounded"></div>
                    <span>Maintenance</span>
                  </div>
                </div>
              </CardContent>
            </Card>
          </TabsContent>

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
                            <div className="flex flex-col items-end gap-2">
                              <Badge variant="default">
                                {booking.duration_hours}h
                              </Badge>
                              {canAccessAdmin() && (
                                <Button 
                                  size="sm" 
                                  variant="outline"
                                  onClick={() => releaseSpace(booking.space_id)}
                                >
                                  Release
                                </Button>
                              )}
                            </div>
                          </div>
                        </CardContent>
                      </Card>
                    ))}
                  </div>
                )}
              </CardContent>
            </Card>
          </TabsContent>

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

        {/* Existing dialogs remain unchanged */}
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
                <p className="text-sm text-slate-500 mt-1">₹{selectedSpace?.hourly_rate || 10} per hour</p>
              </div>
              <div className="flex gap-2">
                <Button onClick={resetBookingFlow} variant="outline" className="flex-1">
                  Cancel
                </Button>
                <Button onClick={createBooking} disabled={loading} className="flex-1">
                  {loading ? 'Creating...' : `Book for ₹${duration * (selectedSpace?.hourly_rate || 10)}`}
                </Button>
              </div>
            </div>
          </DialogContent>
        </Dialog>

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