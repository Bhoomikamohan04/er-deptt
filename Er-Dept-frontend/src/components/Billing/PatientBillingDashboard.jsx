import React, { useState, useEffect } from "react";
import { Search, DollarSign, Download, RefreshCw, Plus, Trash2, Edit } from "lucide-react";
import { supabase } from "../Config/supabase";
import { useAuth } from "../Auth/Authprovider";
import { useNavigate } from "react-router-dom";
import BillingForm from "./BillingForm";
import { toast } from 'react-hot-toast';

// Format date to local string
const formatDate = (dateString) => {
  if (!dateString) return 'N/A';
  const date = new Date(dateString);
  return date.toLocaleDateString('en-IN', {
    year: 'numeric',
    month: 'short',
    day: 'numeric'
  });
};

// Format currency in INR
const formatCurrency = (amount) => {
  if (isNaN(amount)) amount = 0;
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    minimumFractionDigits: 2,
    maximumFractionDigits: 2
  }).format(amount);
};

// Payment status options
const PAYMENT_STATUS = [
  { value: 'all', label: 'All Status', color: 'bg-gray-100' },
  { value: 'paid', label: 'Paid', color: 'bg-green-100 text-green-800' },
  { value: 'unpaid', label: 'Unpaid', color: 'bg-yellow-100 text-yellow-800' },
  { value: 'partial', label: 'Partial', color: 'bg-blue-100 text-blue-800' },
  { value: 'cancelled', label: 'Cancelled', color: 'bg-red-100 text-red-800' }
];

export default function PatientBillingDashboard() {
  const { user } = useAuth();
  const navigate = useNavigate();
  
  // State for bills and UI
  const [bills, setBills] = useState([]);
  const [filteredBills, setFilteredBills] = useState([]);
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [selectedBill, setSelectedBill] = useState(null);
  const [stats, setStats] = useState({
    total: 0,
    paid: 0,
    unpaid: 0,
    partial: 0,
    cancelled: 0
  });
  
  // Handle create new bill
  const handleCreateNewBill = () => {
    setSelectedBill(null);
    setShowCreateModal(true);
  };
  
  // Handle edit bill
  const handleEditBill = (bill) => {
    setSelectedBill(bill);
    setShowCreateModal(true);
  };

  // Fetch bills from Supabase
  const fetchBills = async () => {
    setLoading(true);
    try {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) return;

      const { data, error } = await supabase
        .from('bills')
        .select(`
          *,
          patient:patient_id (id, name, mrno)
        `)
        .order('created_at', { ascending: false });

      if (error) throw error;
      
      // Format the data to include patient info
      const formattedBills = data.map(bill => ({
        ...bill,
        patient_name: bill.patient?.name || 'N/A',
        patient_mrno: bill.patient?.mrno || 'N/A',
        balance: (bill.total_amount || 0) - (bill.paid_amount || 0)
      }));
      
      setBills(formattedBills);
      setFilteredBills(formattedBills);
      
      // Calculate statistics
      const stats = calculateStats(formattedBills);
      setStats(stats);
      
    } catch (error) {
      console.error('Error fetching bills:', error);
      toast.error('Failed to load bills');
    } finally {
      setLoading(false);
    }
  };

  // Calculate statistics
  const calculateStats = (data) => {
    const stats = {
      total: 0,
      paid: 0,
      unpaid: 0,
      partial: 0,
      cancelled: 0
    };

    data.forEach(bill => {
      const amount = parseFloat(bill.total_amount || 0);
      const paid = parseFloat(bill.paid_amount || 0);
      
      stats.total += amount;
      
      if (bill.status === 'paid') {
        stats.paid += amount;
      } else if (bill.status === 'unpaid') {
        stats.unpaid += amount;
      } else if (bill.status === 'partial') {
        stats.partial += (amount - paid);
      } else if (bill.status === 'cancelled') {
        stats.cancelled += amount;
      }
    });

    return stats;
  };

  // Update stats when filteredBills changes
  useEffect(() => {
    const newStats = calculateStats(filteredBills);
    setStats(newStats);
  }, [filteredBills]);

  // Initialize data fetch on component mount
  useEffect(() => {
    fetchBills();
  }, []);

  // Update filtered bills when filters change
  useEffect(() => {
    const filterBills = () => {
      let result = [...bills];
      
      // Apply status filter
      if (statusFilter !== 'all') {
        result = result.filter(bill => bill.status === statusFilter);
      }
      
      // Apply search term
      if (searchTerm) {
        const term = searchTerm.toLowerCase();
        result = result.filter(bill => 
          (bill.patient_name && bill.patient_name.toLowerCase().includes(term)) ||
          (bill.bill_number && bill.bill_number.toString().includes(term)) ||
          (bill.patient_mrno && bill.patient_mrno.toLowerCase().includes(term)) ||
          (bill.total_amount && bill.total_amount.toString().includes(term))
        );
      }
      
      setFilteredBills(result);
    };
    
    filterBills();
  }, [bills, statusFilter, searchTerm]);

  // Handle bill creation/update
  const handleSaveBill = async (billData) => {
    try {
      // Refresh the bills list
      await fetchBills();
      toast.success(`Bill ${selectedBill ? 'updated' : 'created'} successfully`);
      setSelectedBill(null);
      setShowCreateModal(false);
    } catch (error) {
      console.error('Error saving bill:', error);
      toast.error(`Failed to ${selectedBill ? 'update' : 'create'} bill`);
    }
  };

  // Handle bill deletion
  const handleDeleteBill = async (id) => {
    if (!window.confirm('Are you sure you want to delete this bill? This action cannot be undone.')) return;
    
    try {
      const { error } = await supabase
        .from('bills')
        .delete()
        .eq('id', id);

      if (error) throw error;
      
      // Refresh bills list
      await fetchBills();
      toast.success('Bill deleted successfully');
      
    } catch (error) {
      console.error('Error deleting bill:', error);
      toast.error('Failed to delete bill');
    }
  };

  // Get status badge class
  const getStatusBadge = (status) => {
    const statusMap = {
      paid: 'bg-green-100 text-green-800',
      unpaid: 'bg-yellow-100 text-yellow-800',
      partial: 'bg-blue-100 text-blue-800',
      cancelled: 'bg-red-100 text-red-800',
    };
    return statusMap[status?.toLowerCase()] || 'bg-gray-100 text-gray-800';
  };

  // Handle download receipt
  const handleDownloadReceipt = async (billId) => {
    try {
      // Generate or fetch the receipt URL
      const { data, error } = await supabase
        .from('bills')
        .select('receipt_url')
        .eq('id', billId)
        .single();

      if (error) throw error;
      
      if (data.receipt_url) {
        // If receipt exists, open in new tab
        window.open(data.receipt_url, '_blank');
      } else {
        // Otherwise generate a new one
        const response = await fetch('/api/generate-receipt', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ billId })
        });
        
        if (!response.ok) throw new Error('Failed to generate receipt');
        
        const { url } = await response.json();
        window.open(url, '_blank');
      }
    } catch (error) {
      console.error('Error downloading receipt:', error);
      toast.error('Failed to download receipt');
    }
  };

  return (
    <div className="min-h-screen bg-gray-50 p-4">
      {/* Billing Form Modal */}
      {showCreateModal && (
        <div className="fixed inset-0 z-50 overflow-auto bg-black bg-opacity-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-lg shadow-xl w-full max-w-4xl">
            <BillingForm
              bill={selectedBill}
              onClose={() => {
                setShowCreateModal(false);
                setSelectedBill(null);
              }}
              onSave={handleSaveBill}
            />
          </div>
        </div>
      )}
      
      <div className="max-w-7xl mx-auto">
        {/* Header */}
        <div className="mb-6 flex justify-between items-center">
          <div>
            <h1 className="text-2xl font-bold text-gray-900">Billing Dashboard</h1>
            <p className="text-sm text-gray-500">Manage patient bills and payments</p>
          </div>
          <button
            onClick={handleCreateNewBill}
            className="inline-flex items-center px-4 py-2 border border-transparent rounded-md shadow-sm text-sm font-medium text-white bg-blue-600 hover:bg-blue-700 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-blue-500"
          >
            <Plus className="h-4 w-4 mr-2" />
            Create New Bill
          </button>
        </div>
        
        {/* Stats Cards */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4 mb-6">
          <div className="bg-white p-4 rounded-lg shadow">
            <div className="flex items-center">
              <div className="p-3 rounded-full bg-blue-100 text-blue-600 mr-4">
                <DollarSign className="w-6 h-6" />
              </div>
              <div>
                <p className="text-sm font-medium text-gray-600">Total Billing</p>
                <p className="text-2xl font-semibold">{formatCurrency(stats.total)}</p>
              </div>
            </div>
          </div>
          
          <div className="bg-white p-4 rounded-lg shadow">
            <div className="flex items-center">
              <div className="p-3 rounded-full bg-green-100 text-green-600 mr-4">
                <DollarSign className="w-6 h-6" />
              </div>
              <div>
                <p className="text-sm font-medium text-gray-600">Paid</p>
                <p className="text-2xl font-semibold">{formatCurrency(stats.paid)}</p>
              </div>
            </div>
          </div>
          
          <div className="bg-white p-4 rounded-lg shadow">
            <div className="flex items-center">
              <div className="p-3 rounded-full bg-yellow-100 text-yellow-600 mr-4">
                <DollarSign className="w-6 h-6" />
              </div>
              <div>
                <p className="text-sm font-medium text-gray-600">Unpaid</p>
                <p className="text-2xl font-semibold">{formatCurrency(stats.unpaid)}</p>
              </div>
            </div>
          </div>
          
          <div className="bg-white p-4 rounded-lg shadow">
            <div className="flex items-center">
              <div className="p-3 rounded-full bg-blue-100 text-blue-600 mr-4">
                <DollarSign className="w-6 h-6" />
              </div>
              <div>
                <p className="text-sm font-medium text-gray-600">Partial</p>
                <p className="text-2xl font-semibold">{formatCurrency(stats.partial)}</p>
              </div>
            </div>
          </div>
        </div>
        
        {/* Filters and Search */}
        <div className="bg-white p-4 rounded-lg shadow mb-6">
          <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
            <div className="relative flex-1">
              <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none">
                <Search className="h-5 w-5 text-gray-400" />
              </div>
              <input
                type="text"
                placeholder="Search bills..."
                className="block w-full pl-10 pr-3 py-2 border border-gray-300 rounded-md leading-5 bg-white placeholder-gray-500 focus:outline-none focus:ring-blue-500 focus:border-blue-500 sm:text-sm"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
              />
            </div>
            
            <div className="flex items-center space-x-4">
              <select
                className="block w-full pl-3 pr-10 py-2 text-base border border-gray-300 focus:outline-none focus:ring-blue-500 focus:border-blue-500 sm:text-sm rounded-md"
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
              >
                {PAYMENT_STATUS.map((status) => (
                  <option key={status.value} value={status.value}>
                    {status.label}
                  </option>
                ))}
              </select>
              
              <button
                onClick={() => fetchBills()}
                className="inline-flex items-center px-4 py-2 border border-gray-300 shadow-sm text-sm font-medium rounded-md text-gray-700 bg-white hover:bg-gray-50 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-blue-500"
              >
                <RefreshCw className="h-4 w-4 mr-2" />
                Refresh
              </button>
            </div>
          </div>
        </div>
        
        {/* Bills Table */}
        <div className="bg-white shadow overflow-hidden sm:rounded-lg">
          {loading ? (
            <div className="flex justify-center items-center p-8">
              <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-blue-500"></div>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="min-w-full divide-y divide-gray-200">
                <thead className="bg-gray-50">
                  <tr>
                    <th scope="col" className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                      Bill #
                    </th>
                    <th scope="col" className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                      Patient
                    </th>
                    <th scope="col" className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                      Bill Date
                    </th>
                    <th scope="col" className="px-6 py-3 text-right text-xs font-medium text-gray-500 uppercase tracking-wider">
                      Total Amount
                    </th>
                    <th scope="col" className="px-6 py-3 text-right text-xs font-medium text-gray-500 uppercase tracking-wider">
                      Paid
                    </th>
                    <th scope="col" className="px-6 py-3 text-right text-xs font-medium text-gray-500 uppercase tracking-wider">
                      Balance
                    </th>
                    <th scope="col" className="px-6 py-3 text-center text-xs font-medium text-gray-500 uppercase tracking-wider">
                      Status
                    </th>
                    <th scope="col" className="px-6 py-3 text-right text-xs font-medium text-gray-500 uppercase tracking-wider">
                      Actions
                    </th>
                  </tr>
                </thead>
                <tbody className="bg-white divide-y divide-gray-200">
                  {filteredBills.length > 0 ? (
                    filteredBills.map((bill) => (
                      <tr key={bill.id} className="hover:bg-gray-50">
                        <td className="px-6 py-4 whitespace-nowrap text-sm font-medium text-gray-900">
                          {bill.bill_number || 'N/A'}
                        </td>
                        <td className="px-6 py-4 whitespace-nowrap">
                          <div className="text-sm font-medium text-gray-900">{bill.patient_name}</div>
                          <div className="text-sm text-gray-500">MR#{bill.patient_mrno}</div>
                        </td>
                        <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500">
                          {formatDate(bill.bill_date || bill.created_at)}
                        </td>
                        <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-900 text-right">
                          {formatCurrency(bill.total_amount || 0)}
                        </td>
                        <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-900 text-right">
                          {formatCurrency(bill.paid_amount || 0)}
                        </td>
                        <td className={`px-6 py-4 whitespace-nowrap text-sm font-medium text-right ${
                          bill.balance > 0 ? 'text-red-600' : 'text-green-600'
                        }`}>
                          {formatCurrency(Math.abs(bill.balance))}
                        </td>
                        <td className="px-6 py-4 whitespace-nowrap text-center">
                          <span className={`px-2 inline-flex text-xs leading-5 font-semibold rounded-full ${getStatusBadge(bill.status)}`}>
                            {bill.status?.charAt(0).toUpperCase() + bill.status?.slice(1) || 'N/A'}
                          </span>
                        </td>
                        <td className="px-6 py-4 whitespace-nowrap text-right text-sm font-medium">
                          <div className="flex justify-end space-x-2">
                            <button
                              onClick={() => handleDownloadReceipt(bill.id)}
                              className="text-blue-600 hover:text-blue-900"
                              title="Download Receipt"
                            >
                              <Download className="h-5 w-5" />
                            </button>
                            <button
                              onClick={() => handleEditBill(bill)}
                              className="text-indigo-600 hover:text-indigo-900"
                              title="Edit"
                            >
                              <Edit className="h-5 w-5" />
                            </button>
                            <button
                              onClick={() => handleDeleteBill(bill.id)}
                              className="text-red-600 hover:text-red-900"
                              title="Delete"
                            >
                              <Trash2 className="h-5 w-5" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))
                  ) : (
                    <tr>
                      <td colSpan="8" className="px-6 py-4 whitespace-nowrap text-sm text-center text-gray-500">
                        {bills.length === 0 ? 'No bills found. Create your first bill.' : 'No bills match your search criteria.'}
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          )}
        </div>
        
        {/* Footer Info */}
        <div className="mt-4 text-center text-sm text-gray-600">
          Showing {filteredBills.length} of {bills.length} bills
        </div>
      </div>
    </div>
  );
}
