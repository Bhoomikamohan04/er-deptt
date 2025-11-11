import React, { useState, useEffect } from "react";
import { Search, Filter, DollarSign, Calendar, User, Download, RefreshCw, Plus, Trash2, Edit, X, ChevronDown } from "lucide-react";
import { supabase } from "../Config/supabase";
import { useAuth } from "../Auth/Authprovider";
import { useNavigate } from "react-router-dom";
import { toast } from 'react-toastify';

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

const ROLE_CONFIG = {
  admin: {
    canViewAllAnalytics: true,
    canDownloadReceipt: true,
  },
  doctor: {
    canViewAllAnalytics: false,
    canDownloadReceipt: true,
  },
  nurse: {
    canViewAllAnalytics: false,
    canDownloadReceipt: false,
  },
  receptionist: {
    canViewAllAnalytics: false,
    canDownloadReceipt: true,
  }
};

export default function PatientBillingDashboard() {
  const navigate = useNavigate();
  const { user } = useAuth();
  const [billings, setBillings] = useState([]);
  const [filteredBillings, setFilteredBillings] = useState([]);
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [editingBill, setEditingBill] = useState(null);
  const [patients, setPatients] = useState([]);
  const [isPatientDropdownOpen, setIsPatientDropdownOpen] = useState(false);
  const [selectedPatient, setSelectedPatient] = useState(null);
  const [formData, setFormData] = useState({
    amount: '',
    discount: '0',
    status: 'pending',
    description: '',
    dueDate: new Date().toISOString().split('T')[0]
  });

  const roleConfig = ROLE_CONFIG[user?.user_metadata?.role] || ROLE_CONFIG.nurse;

  // Fetch billing data and patients from Supabase
  useEffect(() => {
    fetchBillings();
    fetchPatients();
  }, []);

  const fetchPatients = async () => {
    try {
      const { data, error } = await supabase
        .from('patients')
        .select('id, name, mrno')
        .order('name', { ascending: true });
      
      if (error) throw error;
      setPatients(data || []);
    } catch (error) {
      console.error('Error fetching patients:', error);
      toast.error('Failed to load patients');
      setPatients([]);
    }
  };

  const fetchBillings = async () => {
    try {
      setLoading(true);
      
      // Fetch billing data with patient information
      const { data: billingData, error: billingError } = await supabase
        .from('billing_transactions')
        .select(`
          *,
          patient_id (*)
        `)
        .order('created_at', { ascending: false });

      if (billingError) throw billingError;

      // Format the data
      const formattedData = billingData.map(bill => ({
        ...bill,
        patient_name: bill.patient_id?.name || 'N/A',
        patient_mrno: bill.patient_id?.mrno || 'N/A',
        date: bill.created_at,
        amount: parseFloat(bill.amount || 0),
        status: bill.status || 'pending',
        discount: parseFloat(bill.discount || 0)
      }));

      setBillings(formattedData);
      setFilteredBillings(formattedData);
      
    } catch (error) {
      console.error('Error fetching billings:', error);
      toast.error('Failed to load billing data');
      setBillings([]);
      setFilteredBillings([]);
    } finally {
      setLoading(false);
    }
  };

  // Calculate statistics
  const calculateStats = (data) => {
    const total = data.reduce((sum, bill) => sum + (parseFloat(bill.amount) || 0), 0);
    const paid = data
      .filter(bill => bill.status === 'paid')
      .reduce((sum, bill) => sum + (parseFloat(bill.amount) || 0), 0);
    const pending = data
      .filter(bill => bill.status === 'pending')
      .reduce((sum, bill) => sum + (parseFloat(bill.amount) || 0), 0);
    const overdue = data
      .filter(bill => bill.status === 'overdue')
      .reduce((sum, bill) => sum + (parseFloat(bill.amount) || 0), 0);

    return {
      total: parseFloat(total.toFixed(2)),
      paid: parseFloat(paid.toFixed(2)),
      pending: parseFloat(pending.toFixed(2)),
      overdue: parseFloat(overdue.toFixed(2))
    };
  };

  const stats = calculateStats(filteredBillings);

  // Filter billings based on search and status
  useEffect(() => {
    let filtered = [...billings];

    // Search filter
    if (searchTerm) {
      const term = searchTerm.toLowerCase();
      filtered = filtered.filter(bill => 
        (bill.patient_name?.toLowerCase().includes(term) ||
        bill.patient_mrno?.toLowerCase().includes(term) ||
        bill.id?.toLowerCase().includes(term))
      );
    }

    // Status filter
    if (statusFilter !== "all") {
      filtered = filtered.filter((bill) => bill.status === statusFilter);
    }

    setFilteredBillings(filtered);
  }, [searchTerm, statusFilter, billings]);

  // Handle bill creation
  const handleCreateBill = async (billData) => {
    try {
      const { data, error } = await supabase
        .from('billing_transactions')
        .insert([{
          patient_id: billData.patientId,
          amount: parseFloat(billData.amount || 0),
          status: billData.status || 'pending',
          description: billData.description,
          due_date: billData.dueDate,
          discount: parseFloat(billData.discount || 0),
          created_by: user?.id
        }])
        .select();

      if (error) throw error;
      
      toast.success('Bill created successfully!');
      await fetchBillings(); // Refresh the list
      return { success: true };
    } catch (error) {
      console.error('Error creating bill:', error);
      toast.error(error.message || 'Failed to create bill');
      return { success: false, error };
    }
  };

  // Handle bill update
  const handleUpdateBill = async (id, updates) => {
    try {
      const { error } = await supabase
        .from('billing_transactions')
        .update({
          ...updates,
          updated_at: new Date().toISOString()
        })
        .eq('id', id);

      if (error) throw error;
      
      toast.success('Bill updated successfully!');
      await fetchBillings(); // Refresh the list
      return { success: true };
    } catch (error) {
      console.error('Error updating bill:', error);
      toast.error(error.message || 'Failed to update bill');
      return { success: false, error };
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    
    if (!selectedPatient) {
      toast.error('Please select a patient');
      return;
    }

    try {
      const billData = {
        patient_id: selectedPatient.id,
        amount: parseFloat(formData.amount) || 0,
        discount: parseFloat(formData.discount) || 0,
        status: formData.status,
        description: formData.description,
        due_date: formData.dueDate,
        created_by: user?.id
      };

      if (editingBill) {
        // Update existing bill
        const { error } = await supabase
          .from('billing_transactions')
          .update(billData)
          .eq('id', editingBill.id);

        if (error) throw error;
        toast.success('Bill updated successfully!');
      } else {
        // Create new bill
        const { error } = await supabase
          .from('billing_transactions')
          .insert([billData]);

        if (error) throw error;
        toast.success('Bill created successfully!');
      }

      await fetchBillings();
      setShowCreateModal(false);
      resetForm();
    } catch (error) {
      console.error('Error saving bill:', error);
      toast.error(error.message || 'Failed to save bill');
    }
  };

  const handleEditBill = (bill) => {
    setEditingBill(bill);
    setSelectedPatient({
      id: bill.patient_id,
      name: bill.patient_name,
      mrno: bill.patient_mrno
    });
    setFormData({
      amount: bill.amount.toString(),
      discount: bill.discount.toString(),
      status: bill.status,
      description: bill.description || '',
      dueDate: bill.due_date || new Date().toISOString().split('T')[0]
    });
    setShowCreateModal(true);
  };

  const handleDeleteBill = async (id) => {
    if (!window.confirm('Are you sure you want to delete this bill?')) return;
    
    try {
      const { error } = await supabase
        .from('billing_transactions')
        .delete()
        .eq('id', id);

      if (error) throw error;
      
      toast.success('Bill deleted successfully!');
      await fetchBillings();
    } catch (error) {
      console.error('Error deleting bill:', error);
      toast.error(error.message || 'Failed to delete bill');
    }
  };

  const getStatusBadge = (status) => {
    const statusMap = {
      paid: 'bg-green-100 text-green-800',
      pending: 'bg-yellow-100 text-yellow-800',
      overdue: 'bg-red-100 text-red-800',
    };
    return statusMap[status?.toLowerCase()] || 'bg-gray-100 text-gray-800';
  };

  // Handle download receipt
  const handleDownloadReceipt = async (billingId) => {
    try {
      const { data, error } = await supabase
        .from('billing_transactions')
        .select('receipt_url')
        .eq('id', billingId)
        .single();

      if (error) throw error;
      
      if (data.receipt_url) {
        window.open(data.receipt_url, '_blank');
      } else {
        toast.info('No receipt available for this bill');
      }
    } catch (error) {
      console.error('Error downloading receipt:', error);
      toast.error(error.message || 'Failed to download receipt');
    }
  };

  // Handle refresh
  const handleRefresh = () => {
    fetchBillings();
  };

  return (
    <div className="min-h-screen bg-gray-50">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6">
        {/* Header */}
        <div className="mb-6 flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
          <div>
            <h1 className="text-2xl font-bold text-gray-900">Patient Billing</h1>
            <p className="mt-1 text-sm text-gray-600">
              Manage patient billing and transactions
            </p>
          </div>
          <div className="flex gap-3 w-full sm:w-auto">
            <button
              onClick={handleRefresh}
              className="inline-flex items-center px-3 py-2 border border-gray-300 shadow-sm text-sm leading-4 font-medium rounded-md text-gray-700 bg-white hover:bg-gray-50 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-blue-500"
            >
              <RefreshCw className="h-4 w-4 mr-2" />
              Refresh
            </button>
            <button
              onClick={() => {
                resetForm();
                setShowCreateModal(true);
              }}
              className="flex items-center px-4 py-2 bg-blue-600 text-white rounded-md hover:bg-blue-700 transition-colors"
            >
              <Plus className="w-5 h-5 mr-2" />
              Create Bill
            </button>
          </div>
        </div>

        {/* Stats Cards */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4 mb-6">
          <div className="bg-white p-4 rounded-lg shadow hover:shadow-md transition-shadow">
            <div className="flex items-center">
              <div className="p-3 rounded-full bg-blue-100 text-blue-600">
                <DollarSign className="h-6 w-6" />
              </div>
              <div className="ml-4">
                <p className="text-sm font-medium text-gray-500">Total Revenue</p>
                <p className="text-2xl font-semibold text-gray-900">{formatCurrency(stats.total)}</p>
              </div>
            </div>
          </div>
          <div className="bg-white p-4 rounded-lg shadow hover:shadow-md transition-shadow">
            <div className="flex items-center">
              <div className="p-3 rounded-full bg-green-100 text-green-600">
                <DollarSign className="h-6 w-6" />
              </div>
              <div className="ml-4">
                <p className="text-sm font-medium text-gray-500">Paid</p>
                <p className="text-2xl font-semibold text-gray-900">{formatCurrency(stats.paid)}</p>
                {stats.total > 0 && (
                  <p className="text-xs text-green-600">
                    {((stats.paid / stats.total) * 100).toFixed(1)}% of total
                  </p>
                )}
              </div>
            </div>
          </div>
          <div className="bg-white p-4 rounded-lg shadow hover:shadow-md transition-shadow">
            <div className="flex items-center">
              <div className="p-3 rounded-full bg-yellow-100 text-yellow-600">
                <DollarSign className="h-6 w-6" />
              </div>
              <div className="ml-4">
                <p className="text-sm font-medium text-gray-500">Pending</p>
                <p className="text-2xl font-semibold text-gray-900">{formatCurrency(stats.pending)}</p>
                {stats.total > 0 && (
                  <p className="text-xs text-yellow-600">
                    {((stats.pending / stats.total) * 100).toFixed(1)}% of total
                  </p>
                )}
              </div>
            </div>
          </div>
          <div className="bg-white p-4 rounded-lg shadow hover:shadow-md transition-shadow">
            <div className="flex items-center">
              <div className="p-3 rounded-full bg-red-100 text-red-600">
                <DollarSign className="h-6 w-6" />
              </div>
              <div className="ml-4">
                <p className="text-sm font-medium text-gray-500">Overdue</p>
                <p className="text-2xl font-semibold text-gray-900">{formatCurrency(stats.overdue)}</p>
                {stats.total > 0 && (
                  <p className="text-xs text-red-600">
                    {((stats.overdue / stats.total) * 100).toFixed(1)}% of total
                  </p>
                )}
              </div>
            </div>
          </div>
        </div>

        {/* Search and Filter */}
        <div className="bg-white rounded-lg shadow p-4 mb-6">
          <div className="flex flex-col sm:flex-row gap-4">
            <div className="relative flex-1">
              <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none">
                <Search className="h-5 w-5 text-gray-400" />
              </div>
              <input
                type="text"
                className="block w-full pl-10 pr-3 py-2 border border-gray-300 rounded-md leading-5 bg-white placeholder-gray-500 focus:outline-none focus:ring-blue-500 focus:border-blue-500 sm:text-sm"
                placeholder="Search by patient name, MR number, or bill ID"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
              />
            </div>
            <div className="w-full sm:w-48">
              <select
                className="block w-full pl-3 pr-10 py-2 text-base border border-gray-300 focus:outline-none focus:ring-blue-500 focus:border-blue-500 sm:text-sm rounded-md"
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
              >
                <option value="all">All Status</option>
                <option value="paid">Paid</option>
                <option value="pending">Pending</option>
                <option value="overdue">Overdue</option>
              </select>
            </div>
            <button
              onClick={() => {
                setSearchTerm('');
                setStatusFilter('all');
              }}
              className="px-4 py-2 border border-gray-300 rounded-md text-sm font-medium text-gray-700 bg-white hover:bg-gray-50 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-blue-500"
            >
              Clear Filters
            </button>
          </div>
        </div>

        {/* Billing Table */}
        <div className="bg-white shadow overflow-hidden sm:rounded-lg">
          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-gray-200">
              <thead className="bg-gray-50">
                <tr>
                  <th scope="col" className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                    Patient
                  </th>
                  <th scope="col" className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                    Bill Date
                  </th>
                  <th scope="col" className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                    Amount
                  </th>
                  <th scope="col" className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                    Status
                  </th>
                  <th scope="col" className="px-6 py-3 text-right text-xs font-medium text-gray-500 uppercase tracking-wider">
                    Actions
                  </th>
                </tr>
              </thead>
              <tbody className="bg-white divide-y divide-gray-200">
                {loading ? (
                  <tr>
                    <td colSpan="5" className="px-6 py-4 text-center">
                      <div className="flex justify-center">
                        <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-blue-600"></div>
                      </div>
                    </td>
                  </tr>
                ) : filteredBillings.length === 0 ? (
                  <tr>
                    <td colSpan="5" className="px-6 py-4 text-center text-gray-500">
                      {billings.length === 0 ? 'No billing records found' : 'No matching records found'}
                    </td>
                  </tr>
                ) : (
                  filteredBillings.map((bill) => (
                    <tr key={bill.id} className="hover:bg-gray-50">
                      <td className="px-6 py-4 whitespace-nowrap">
                        <div className="flex items-center">
                          <div className="flex-shrink-0 h-10 w-10 flex items-center justify-center rounded-full bg-blue-100 text-blue-600">
                            <User className="h-5 w-5" />
                          </div>
                          <div className="ml-4">
                            <div className="text-sm font-medium text-gray-900">{bill.patient_name}</div>
                            <div className="text-sm text-gray-500">MR#{bill.patient_mrno}</div>
                          </div>
                        </div>
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap">
                        <div className="text-sm text-gray-900">{formatDate(bill.date)}</div>
                        {bill.due_date && (
                          <div className="text-xs text-gray-500">
                            Due: {formatDate(bill.due_date)}
                          </div>
                        )}
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap">
                        <div className="text-sm font-medium text-gray-900">{formatCurrency(bill.amount)}</div>
                        {bill.discount > 0 && (
                          <div className="text-xs text-gray-500">
                            Discount: {formatCurrency(bill.discount)}
                          </div>
                        )}
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap">
                        <div className="flex flex-col gap-1">
                          <span className={`px-2 inline-flex text-xs leading-5 font-semibold rounded-full ${getStatusBadge(bill.status)}`}>
                            {bill.status?.charAt(0).toUpperCase() + bill.status?.slice(1)}
                          </span>
                          {bill.status === 'pending' && bill.due_date && new Date(bill.due_date) < new Date() && (
                            <span className="px-2 inline-flex text-xs leading-5 font-semibold rounded-full bg-red-100 text-red-800">
                              Overdue
                            </span>
                          )}
                        </div>
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap text-right text-sm font-medium">
                        <div className="flex justify-end space-x-2">
                          {bill.receipt_url && (
                            <button
                              onClick={() => handleDownloadReceipt(bill.id)}
                              className="text-blue-600 hover:text-blue-900"
                              title="Download Receipt"
                            >
                              <Download className="h-5 w-5" />
                            </button>
                          )}
                          <button
                            onClick={() => handleEditBill(bill)}
                            className="text-indigo-600 hover:text-indigo-900"
                            title="Edit Bill"
                          >
                            <Edit className="h-5 w-5" />
                          </button>
                          <button
                            onClick={() => handleDeleteBill(bill.id)}
                            className="text-red-600 hover:text-red-900"
                            title="Delete Bill"
                          >
                            <Trash2 className="h-5 w-5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
          
          {/* Pagination */}
          {filteredBillings.length > 0 && (
            <div className="bg-white px-4 py-3 flex items-center justify-between border-t border-gray-200 sm:px-6">
              <div className="flex-1 flex justify-between sm:hidden">
                <button className="relative inline-flex items-center px-4 py-2 border border-gray-300 text-sm font-medium rounded-md text-gray-700 bg-white hover:bg-gray-50">
                  Previous
                </button>
                <button className="ml-3 relative inline-flex items-center px-4 py-2 border border-gray-300 text-sm font-medium rounded-md text-gray-700 bg-white hover:bg-gray-50">
                  Next
                </button>
              </div>
              <div className="hidden sm:flex-1 sm:flex sm:items-center sm:justify-between">
                <div>
                  <p className="text-sm text-gray-700">
                    Showing <span className="font-medium">1</span> to <span className="font-medium">{Math.min(10, filteredBillings.length)}</span> of{' '}
                    <span className="font-medium">{filteredBillings.length}</span> results
                  </p>
                </div>
                <div>
                  <nav className="relative z-0 inline-flex rounded-md shadow-sm -space-x-px" aria-label="Pagination">
                    <button className="relative inline-flex items-center px-2 py-2 rounded-l-md border border-gray-300 bg-white text-sm font-medium text-gray-500 hover:bg-gray-50">
                      <span className="sr-only">Previous</span>
                      <svg className="h-5 w-5" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 20 20" fill="currentColor" aria-hidden="true">
                        <path fillRule="evenodd" d="M12.707 5.293a1 1 0 010 1.414L9.414 10l3.293 3.293a1 1 0 01-1.414 1.414l-4-4a1 1 0 010-1.414l4-4a1 1 0 011.414 0z" clipRule="evenodd" />
                      </svg>
                    </button>
                    <button
                      aria-current="page"
                      className="z-10 bg-blue-50 border-blue-500 text-blue-600 relative inline-flex items-center px-4 py-2 border text-sm font-medium"
                    >
                      1
                    </button>
                    <button className="bg-white border-gray-300 text-gray-500 hover:bg-gray-50 relative inline-flex items-center px-4 py-2 border text-sm font-medium">
                      2
                    </button>
                    <button className="relative inline-flex items-center px-2 py-2 rounded-r-md border border-gray-300 bg-white text-sm font-medium text-gray-500 hover:bg-gray-50">
                      <span className="sr-only">Next</span>
                      <svg className="h-5 w-5" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 20 20" fill="currentColor" aria-hidden="true">
                        <path fillRule="evenodd" d="M7.293 14.707a1 1 0 010-1.414L10.586 10 7.293 6.707a1 1 0 011.414-1.414l4 4a1 1 0 010 1.414l-4 4a1 1 0 01-1.414 0z" clipRule="evenodd" />
                      </svg>
                    </button>
                  </nav>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Create/Edit Bill Modal */}
        {showCreateModal && (
          <div className="fixed z-10 inset-0 overflow-y-auto" aria-labelledby="modal-title" role="dialog" aria-modal="true">
            <div className="flex items-center justify-center min-h-screen pt-4 px-4 pb-20 text-center sm:block sm:p-0">
              <div className="fixed inset-0 bg-gray-500 bg-opacity-75 transition-opacity" aria-hidden="true" onClick={() => {
                setShowCreateModal(false);
                setEditingBill(null);
              }}></div>

              <span className="hidden sm:inline-block sm:align-middle sm:h-screen" aria-hidden="true">&#8203;</span>

              <div className="inline-block align-bottom bg-white rounded-lg text-left overflow-hidden shadow-xl transform transition-all sm:my-8 sm:align-middle sm:max-w-2xl sm:w-full">
                <div className="bg-white px-4 pt-5 pb-4 sm:p-6 sm:pb-4">
                  <div className="sm:flex sm:items-start">
                    <div className="mt-3 text-center sm:mt-0 sm:ml-4 sm:text-left w-full">
                      <h3 className="text-lg leading-6 font-medium text-gray-900" id="modal-title">
                        {editingBill ? 'Edit Bill' : 'Create New Bill'}
                      </h3>
                      <div className="mt-4">
                        <form id="billForm" className="grid grid-cols-1 gap-y-6 gap-x-4 sm:grid-cols-6">
                          {/* Patient Selection */}
                          <div className="sm:col-span-6">
                            <label htmlFor="patient" className="block text-sm font-medium text-gray-700">
                              Patient
                            </label>
                            <select
                              id="patient"
                              name="patient"
                              className="mt-1 block w-full pl-3 pr-10 py-2 text-base border border-gray-300 focus:outline-none focus:ring-blue-500 focus:border-blue-500 sm:text-sm rounded-md"
                              defaultValue={editingBill?.patient_id || ''}
                              required
                            >
                              <option value="">Select a patient</option>
                              {/* This would be populated with patients from your database */}
                            </select>
                          </div>

                          {/* Bill Amount */}
                          <div className="sm:col-span-3">
                            <label htmlFor="amount" className="block text-sm font-medium text-gray-700">
                              Amount (₹)
                            </label>
                            <input
                              type="number"
                              name="amount"
                              id="amount"
                              className="mt-1 block w-full border border-gray-300 rounded-md shadow-sm py-2 px-3 focus:outline-none focus:ring-blue-500 focus:border-blue-500 sm:text-sm"
                              placeholder="0.00"
                              step="0.01"
                              min="0"
                              defaultValue={editingBill?.amount || ''}
                              required
                            />
                          </div>

                          {/* Discount */}
                          <div className="sm:col-span-3">
                            <label htmlFor="discount" className="block text-sm font-medium text-gray-700">
                              Discount (₹)
                            </label>
                            <input
                              type="number"
                              name="discount"
                              id="discount"
                              className="mt-1 block w-full border border-gray-300 rounded-md shadow-sm py-2 px-3 focus:outline-none focus:ring-blue-500 focus:border-blue-500 sm:text-sm"
                              placeholder="0.00"
                              step="0.01"
                              min="0"
                              defaultValue={editingBill?.discount || '0.00'}
                            />
                          </div>

                          {/* Status */}
                          <div className="sm:col-span-3">
                            <label htmlFor="status" className="block text-sm font-medium text-gray-700">
                              Status
                            </label>
                            <select
                              id="status"
                              name="status"
                              className="mt-1 block w-full pl-3 pr-10 py-2 text-base border border-gray-300 focus:outline-none focus:ring-blue-500 focus:border-blue-500 sm:text-sm rounded-md"
                              defaultValue={editingBill?.status || 'pending'}
                              required
                            >
                              <option value="pending">Pending</option>
                              <option value="paid">Paid</option>
                              <option value="overdue">Overdue</option>
                            </select>
                          </div>

                          {/* Due Date */}
                          <div className="sm:col-span-3">
                            <label htmlFor="dueDate" className="block text-sm font-medium text-gray-700">
                              Due Date
                            </label>
                            <input
                              type="date"
                              name="dueDate"
                              id="dueDate"
                              className="mt-1 block w-full border border-gray-300 rounded-md shadow-sm py-2 px-3 focus:outline-none focus:ring-blue-500 focus:border-blue-500 sm:text-sm"
                              defaultValue={editingBill?.due_date?.split('T')[0] || ''}
                            />
                          </div>

                          {/* Description */}
                          <div className="sm:col-span-6">
                            <label htmlFor="description" className="block text-sm font-medium text-gray-700">
                              Description
                            </label>
                            <textarea
                              id="description"
                              name="description"
                              rows={3}
                              className="mt-1 block w-full border border-gray-300 rounded-md shadow-sm focus:ring-blue-500 focus:border-blue-500 sm:text-sm"
                              defaultValue={editingBill?.description || ''}
                            />
                          </div>
                        </form>
                      </div>
                    </div>
                  </div>
                </div>
                <div className="bg-gray-50 px-4 py-3 sm:px-6 sm:flex sm:flex-row-reverse">
                  <button
                    type="button"
                    className="w-full inline-flex justify-center rounded-md border border-transparent shadow-sm px-4 py-2 bg-blue-600 text-base font-medium text-white hover:bg-blue-700 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-blue-500 sm:ml-3 sm:w-auto sm:text-sm"
                    onClick={async () => {
                      const form = document.getElementById('billForm');
                      const formData = new FormData(form);
                      
                      const billData = {
                        patientId: formData.get('patient'),
                        amount: formData.get('amount'),
                        status: formData.get('status'),
                        description: formData.get('description'),
                        dueDate: formData.get('dueDate'),
                        discount: formData.get('discount') || 0
                      };

                      if (editingBill) {
                        await handleUpdateBill(editingBill.id, billData);
                      } else {
                        await handleCreateBill(billData);
                      }
                      
                      setShowCreateModal(false);
                      setEditingBill(null);
                    }}
                  >
                    {editingBill ? 'Update Bill' : 'Create Bill'}
                  </button>
                  <button
                    type="button"
                    className="mt-3 w-full inline-flex justify-center rounded-md border border-gray-300 shadow-sm px-4 py-2 bg-white text-base font-medium text-gray-700 hover:bg-gray-50 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-indigo-500 sm:mt-0 sm:ml-3 sm:w-auto sm:text-sm"
                    onClick={() => {
                      setShowCreateModal(false);
                      setEditingBill(null);
                    }}
                  >
                    Cancel
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Footer Info */}
        <div className="mt-4 sm:mt-6 text-center text-xs sm:text-sm text-gray-600">
          Showing {filteredBillings.length} of {billings.length} billing records
        </div>
      </div>
    </div>
  );
}
