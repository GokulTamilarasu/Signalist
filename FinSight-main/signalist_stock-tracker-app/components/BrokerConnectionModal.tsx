'use client';

import { useState } from 'react';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';

interface BrokerConnectionModalProps {
  children: React.ReactNode;
  onConnect: (broker: string) => Promise<string>;
  onStoreCredentials: (broker: string, credentials: { username: string; password: string }) => void;
  onAutoLogin: (broker: string, credentials: { username: string; password: string }) => void;
  onLoginWithStored: (broker: string, otp: string) => void;
  onDeleteCredentials: (broker: string) => void;
  onInitiateWebsiteLogin: (broker: string) => void;
  connections: any[];
}

const BROKERS = [
  { id: 'zerodha', name: 'Zerodha Kite', logo: '🟢' },
  { id: 'upstox', name: 'Upstox', logo: '🔵' },
  { id: 'groww', name: 'Groww', logo: '🟡' },
];

export default function BrokerConnectionModal({ 
  children, 
  onConnect, 
  onStoreCredentials, 
  onAutoLogin,
  onLoginWithStored,
  onDeleteCredentials,
  onInitiateWebsiteLogin,
  connections 
}: BrokerConnectionModalProps) {
  const [open, setOpen] = useState(false);
  const [selectedBroker, setSelectedBroker] = useState<string>('');
  const [showCredentialsForm, setShowCredentialsForm] = useState(false);
  const [showStoragePrompt, setShowStoragePrompt] = useState(false);
  const [showOtpForm, setShowOtpForm] = useState(false);
  const [credentials, setCredentials] = useState({ username: '', password: '' });
  const [otp, setOtp] = useState('');
  const [loading, setLoading] = useState(false);

  const handleBrokerSelect = (broker: string) => {
    setSelectedBroker(broker);
    const connection = connections.find(c => c.broker === broker);
    
    if (connection?.isCredentialsStored) {
      // Only show OTP if user has completed website login
      if (connection.needsWebsiteLogin) {
        setShowOtpForm(true);
      } else {
        // User needs to complete website login first
        setShowCredentialsForm(true);
      }
    } else {
      setShowCredentialsForm(true);
    }
  };

  const handleConnect = async () => {
    setLoading(true);
    try {
      const url = await onConnect(selectedBroker);
      if (url) {
        window.location.href = url;
      }
      setOpen(false);
    } catch (e) {
      console.error('Connection failed:', e);
    } finally {
      setLoading(false);
    }
  };

  const handleCredentialsSubmit = () => {
    setShowCredentialsForm(false);
    setShowStoragePrompt(true);
  };

  const handleStoreCredentials = async () => {
    setLoading(true);
    try {
      await onStoreCredentials(selectedBroker, credentials);
      setShowStoragePrompt(false);
      setShowOtpForm(true);
    } catch (e) {
      console.error('Credential storage failed:', e);
    } finally {
      setLoading(false);
    }
  };

  const handleAutoLogin = async () => {
    setLoading(true);
    try {
      await onAutoLogin(selectedBroker, credentials);
      setOpen(false);
    } catch (e) {
      console.error('Auto login failed:', e);
    } finally {
      setLoading(false);
    }
  };

  const handleOtpLogin = async () => {
    setLoading(true);
    try {
      await onLoginWithStored(selectedBroker, otp);
      setOpen(false);
    } catch (e) {
      console.error('OTP login failed:', e);
    } finally {
      setLoading(false);
    }
  };

  const handleDeleteCredentials = async () => {
    setLoading(true);
    try {
      await onDeleteCredentials(selectedBroker);
      setOpen(false);
    } catch (e) {
      console.error('Delete credentials failed:', e);
    } finally {
      setLoading(false);
    }
  };

  const handleWebsiteLogin = async () => {
    setLoading(true);
    try {
      await onInitiateWebsiteLogin(selectedBroker);
      setOpen(false);
    } catch (e) {
      console.error('Website login initiation failed:', e);
    } finally {
      setLoading(false);
    }
  };

  const resetForm = () => {
    setSelectedBroker('');
    setShowCredentialsForm(false);
    setShowStoragePrompt(false);
    setShowOtpForm(false);
    setCredentials({ username: '', password: '' });
    setOtp('');
  };

  return (
    <Dialog open={open} onOpenChange={(newOpen) => {
      setOpen(newOpen);
      if (!newOpen) resetForm();
    }}>
      <DialogTrigger asChild>
        {children}
      </DialogTrigger>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Connect Brokerage Account</DialogTitle>
        </DialogHeader>
        
        <div className="space-y-4">
          {!selectedBroker && (
            <div className="space-y-3">
              <p className="text-sm text-gray-400">Choose your brokerage platform:</p>
              {BROKERS.map((broker) => {
                const connection = connections.find(c => c.broker === broker.id);
                return (
                  <div key={broker.id} className="flex gap-2">
                    <Button
                      variant="outline"
                      className="flex-1 justify-start"
                      onClick={() => handleBrokerSelect(broker.id)}
                    >
                      <span className="mr-2">{broker.logo}</span>
                      {broker.name}
                      {connection && (
                        <span className="ml-auto text-xs text-green-400">
                          {connection.isCredentialsStored ? 'Stored' : 'Connected'}
                        </span>
                      )}
                    </Button>
                    {connection?.isCredentialsStored && (
                      <Button
                        variant="outline"
                        size="sm"
                        className="text-red-400 border-red-400 hover:bg-red-400 hover:text-white"
                        onClick={() => handleDeleteCredentials(broker.id)}
                        disabled={loading}
                      >
                        🗑️
                      </Button>
                    )}
                  </div>
                );
              })}
            </div>
          )}

          {selectedBroker && !showCredentialsForm && !showOtpForm && (
            <div className="space-y-3">
              <p className="text-sm text-gray-400">
                Connect to {BROKERS.find(b => b.id === selectedBroker)?.name}?
              </p>
              <div className="flex gap-2">
                <Button onClick={handleConnect} disabled={loading} className="flex-1">
                  {loading ? 'Connecting...' : 'Connect'}
                </Button>
                <Button variant="outline" onClick={resetForm}>
                  Back
                </Button>
              </div>
            </div>
          )}

          {showCredentialsForm && (
            <div className="space-y-3">
              <p className="text-sm text-gray-400">
                Enter your {BROKERS.find(b => b.id === selectedBroker)?.name} credentials:
              </p>
              <div className="space-y-2">
                <Label htmlFor="username">Username</Label>
                <Input
                  id="username"
                  value={credentials.username}
                  onChange={(e) => setCredentials(prev => ({ ...prev, username: e.target.value }))}
                  placeholder="Enter username"
                />
                <Label htmlFor="password">Password</Label>
                <Input
                  id="password"
                  type="password"
                  value={credentials.password}
                  onChange={(e) => setCredentials(prev => ({ ...prev, password: e.target.value }))}
                  placeholder="Enter password"
                />
              </div>
              <div className="flex gap-2">
                <Button onClick={handleCredentialsSubmit} disabled={loading || !credentials.username || !credentials.password} className="flex-1">
                  Continue
                </Button>
                <Button variant="outline" onClick={resetForm}>
                  Cancel
                </Button>
              </div>
            </div>
          )}

          {showStoragePrompt && (
            <div className="space-y-3">
              <p className="text-sm text-gray-400">
                Would you like to store your credentials for future logins?
              </p>
              <p className="text-xs text-gray-500">
                This will allow you to login quickly with just an OTP verification.
              </p>
              <div className="flex gap-2">
                <Button onClick={handleStoreCredentials} disabled={loading} className="flex-1">
                  {loading ? 'Storing...' : 'Yes, Store'}
                </Button>
                <Button onClick={handleAutoLogin} disabled={loading} variant="outline" className="flex-1">
                  {loading ? 'Logging in...' : 'No, Login Now'}
                </Button>
              </div>
            </div>
          )}

          {showOtpForm && (
            <div className="space-y-3">
              <p className="text-sm text-gray-400">
                Enter OTP sent to your registered mobile/email:
              </p>
              <div className="space-y-2">
                <Label htmlFor="otp">OTP</Label>
                <Input
                  id="otp"
                  value={otp}
                  onChange={(e) => setOtp(e.target.value)}
                  placeholder="Enter 6-digit OTP"
                  maxLength={6}
                />
              </div>
              <div className="flex gap-2">
                <Button onClick={handleOtpLogin} disabled={loading} className="flex-1">
                  {loading ? 'Logging in...' : 'Login'}
                </Button>
                <Button variant="outline" onClick={resetForm}>
                  Cancel
                </Button>
              </div>
              <div className="pt-2 border-t border-gray-600">
                <Button 
                  onClick={handleDeleteCredentials} 
                  variant="outline" 
                  className="w-full text-red-400 border-red-400 hover:bg-red-400 hover:text-white"
                  disabled={loading}
                >
                  {loading ? 'Deleting...' : 'Delete Stored Credentials'}
                </Button>
              </div>
            </div>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}
