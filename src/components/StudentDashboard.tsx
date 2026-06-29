/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect } from 'react';
import { 
  LogOut, GraduationCap, CheckCircle2, Clock, AlertCircle, BookOpen, 
  ExternalLink, ChevronRight, Award, ClipboardList, Filter,
  CreditCard, ShieldCheck, Landmark, Receipt, Plus
} from 'lucide-react';
import { motion } from 'motion/react';
import { Syllabus, Progress, Fee } from '../types';
import { apiFetch } from '../lib/api';

interface StudentDashboardProps {
  user: any;
  token: string;
  onLogout: () => void;
}

export default function StudentDashboard({ user, token, onLogout }: StudentDashboardProps) {
  const [activeTab, setActiveTab] = useState<'syllabus' | 'fees'>('syllabus');
  const [syllabusList, setSyllabusList] = useState<Syllabus[]>([]);
  const [progressList, setProgressList] = useState<Progress[]>([]);
  const [feesList, setFeesList] = useState<Fee[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedTopic, setSelectedTopic] = useState<Syllabus | null>(null);
  const [updatingId, setUpdatingId] = useState<string | null>(null);
  const [filterSubject, setFilterSubject] = useState<string>('All');
  const [filterStatus, setFilterStatus] = useState<string>('All');

  // Payment Gateway states
  const [showPaymentModal, setShowPaymentModal] = useState<Fee | null>(null);
  const [payMethod, setPayMethod] = useState<'card' | 'upi'>('upi');
  const [payCardNumber, setPayCardNumber] = useState('');
  const [payExpiry, setPayExpiry] = useState('');
  const [payCVV, setPayCVV] = useState('');
  const [payName, setPayName] = useState('');
  const [upiTxRef, setUpiTxRef] = useState('');
  const [paymentStep, setPaymentStep] = useState<'form' | 'processing' | 'success'>('form');
  const [paymentError, setPaymentError] = useState<string | null>(null);
  const [paidFeeDetails, setPaidFeeDetails] = useState<any>(null);

  // Load syllabus and progress
  const loadData = async () => {
    try {
      const [sysRes, progRes, feesRes] = await Promise.all([
        apiFetch('/api/syllabus', { headers: { 'Authorization': `Bearer ${token}` } }),
        apiFetch('/api/progress', { headers: { 'Authorization': `Bearer ${token}` } }),
        apiFetch('/api/student/fees', { headers: { 'Authorization': `Bearer ${token}` } })
      ]);

      if (sysRes.ok && progRes.ok && feesRes.ok) {
        const sysData = await sysRes.json();
        const progData = await progRes.json();
        const feesData = await feesRes.json();
        setSyllabusList(sysData);
        setProgressList(progData);
        setFeesList(feesData);
        if (sysData.length > 0 && !selectedTopic) {
          setSelectedTopic(sysData[0]);
        }
      }
    } catch (err) {
      console.error('Error fetching student data:', err);
    } finally {
      setLoading(false);
    }
  };

  const handlePayFee = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!showPaymentModal) return;
    setPaymentError(null);
    setPaymentStep('processing');

    await new Promise(resolve => setTimeout(resolve, 1500));

    try {
      const res = await apiFetch(`/api/payments/fees/${showPaymentModal.id}/pay`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`
        },
        body: JSON.stringify({
          method: payMethod,
          upiTxRef: payMethod === 'upi' ? upiTxRef : undefined
        })
      });

      if (res.ok) {
        const updatedFee = await res.json();
        setFeesList(prev => prev.map(f => f.id === updatedFee.id ? updatedFee : f));
        setPaidFeeDetails(updatedFee);
        setPaymentStep('success');
      } else {
        const data = await res.json();
        setPaymentError(data.error || 'Payment authorization failed');
        setPaymentStep('form');
      }
    } catch (err: any) {
      setPaymentError(err.message || 'Payment system offline');
      setPaymentStep('form');
    }
  };

  useEffect(() => {
    loadData();
  }, [token]);

  // Update syllabus progress
  const handleUpdateStatus = async (syllabusId: string, newStatus: 'not_started' | 'in_progress' | 'completed') => {
    setUpdatingId(syllabusId);
    try {
      const res = await apiFetch('/api/student/progress', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`
        },
        body: JSON.stringify({ syllabusId, status: newStatus })
      });

      if (res.ok) {
        const updatedProg = await res.json();
        setProgressList(prev => {
          const index = prev.findIndex(p => p.syllabusId === syllabusId);
          if (index > -1) {
            const copy = [...prev];
            copy[index] = updatedProg;
            return copy;
          } else {
            return [...prev, updatedProg];
          }
        });
      }
    } catch (err) {
      console.error('Failed to update progress', err);
    } finally {
      setUpdatingId(null);
    }
  };

  // Helper: Get progress for a syllabus topic
  const getTopicProgress = (syllabusId: string): Progress | undefined => {
    return progressList.find(p => p.syllabusId === syllabusId);
  };

  // Unique subjects
  const subjects = ['All', ...new Set(syllabusList.map(item => item.subject))];

  // Filtered list
  const filteredSyllabus = syllabusList.filter(item => {
    const prog = getTopicProgress(item.id);
    const status = prog ? prog.status : 'not_started';

    const matchSubject = filterSubject === 'All' || item.subject === filterSubject;
    const matchStatus = filterStatus === 'All' ||
      (filterStatus === 'completed' && status === 'completed') ||
      (filterStatus === 'in_progress' && status === 'in_progress') ||
      (filterStatus === 'not_started' && status === 'not_started');

    return matchSubject && matchStatus;
  });

  // Calculate overall metrics
  const completedCount = progressList.filter(p => p.status === 'completed').length;
  const inProgressCount = progressList.filter(p => p.status === 'in_progress').length;
  const totalTopics = syllabusList.length;
  const completionRate = totalTopics > 0 ? Math.round((completedCount / totalTopics) * 100) : 0;

  // Render status badge
  const renderStatusBadge = (status: 'not_started' | 'in_progress' | 'completed') => {
    switch (status) {
      case 'completed':
        return (
          <span className="inline-flex items-center px-2.5 py-1.5 rounded-full text-xs font-bold bg-emerald-50 text-emerald-700 border border-emerald-100">
            <CheckCircle2 className="mr-1 h-3.5 w-3.5" />
            Completed
          </span>
        );
      case 'in_progress':
        return (
          <span className="inline-flex items-center px-2.5 py-1.5 rounded-full text-xs font-bold bg-amber-50 text-amber-700 border border-amber-100">
            <Clock className="mr-1 h-3.5 w-3.5" />
            In Progress
          </span>
        );
      default:
        return (
          <span className="inline-flex items-center px-2.5 py-1.5 rounded-full text-xs font-bold bg-slate-100 text-slate-700 border border-slate-200">
            <AlertCircle className="mr-1 h-3.5 w-3.5" />
            Not Started
          </span>
        );
    }
  };

  return (
    <div className="h-screen bg-[#f8fafc] flex overflow-hidden font-sans text-slate-900">
      {/* Navigation Sidebar */}
      <aside className="w-64 bg-slate-900 flex flex-col shrink-0 hidden md:flex">
        <div className="p-6 flex-1 flex flex-col">
          <div className="flex items-center gap-3 mb-8">
            <img src="/assets/logo.png" className="w-9 h-9 rounded-lg object-contain bg-white p-0.5 shadow-sm" alt="THIK CODEACADMEY Logo" />
            <div className="flex flex-col">
              <span className="text-white font-black text-base tracking-wider leading-none">THIK</span>
              <span className="text-indigo-400 font-bold text-[10px] tracking-widest uppercase leading-none mt-1">CODEACADMEY</span>
            </div>
          </div>
          <nav className="space-y-1.5 flex-1">
            <button
              onClick={() => setActiveTab('syllabus')}
              className={`w-full flex items-center gap-3 px-3 py-2 rounded-md text-xs font-bold uppercase tracking-wider transition-colors text-left ${
                activeTab === 'syllabus' ? 'bg-indigo-600 text-white' : 'text-slate-400 hover:text-white hover:bg-slate-800'
              }`}
            >
              <GraduationCap className="h-4 w-4" />
              <span>My Syllabus</span>
            </button>
            <button
              onClick={() => setActiveTab('fees')}
              className={`w-full flex items-center gap-3 px-3 py-2 rounded-md text-xs font-bold uppercase tracking-wider transition-colors text-left mt-1 ${
                activeTab === 'fees' ? 'bg-indigo-600 text-white' : 'text-slate-400 hover:text-white hover:bg-slate-800'
              }`}
            >
              <CreditCard className="h-4 w-4" />
              <span>Fees & Invoices ({feesList.filter(f => f.status === 'unpaid').length})</span>
            </button>
            <div className="pt-6 px-3 text-[10px] font-bold text-slate-500 uppercase tracking-widest">Enrolled Course</div>
            <div className="px-3 py-2 text-xs font-bold text-slate-400">
              {user.className}
            </div>
          </nav>
          
          <div className="mt-auto bg-slate-800 rounded-xl p-4">
            <p className="text-[9px] font-bold text-slate-400 mb-1 uppercase tracking-widest">STUDENT</p>
            <p className="text-sm text-white font-bold">{user.name}</p>
            <p className="text-[10px] text-indigo-400 mt-2 font-mono">ID: {user.studentId}</p>
          </div>
        </div>
      </aside>

      {/* Main Content Area */}
      <main className="flex-1 flex flex-col overflow-hidden">
        {/* Header */}
        <header className="h-16 bg-white border-b border-slate-200 flex items-center justify-between px-8 shrink-0">
          <div className="flex flex-col">
            <h1 className="text-sm font-black text-slate-900 uppercase tracking-wider">Academic Control Center</h1>
            <p className="text-[10px] text-slate-500 font-bold uppercase tracking-wider">{user.className}</p>
          </div>
          <div className="flex items-center gap-4">
            <div className="h-8 px-3 bg-emerald-50 border border-emerald-200 rounded-full flex items-center gap-2">
              <div className="w-2 h-2 bg-emerald-500 rounded-full"></div>
              <span className="text-[10px] font-bold text-emerald-700 uppercase tracking-wider">Database Encrypted & Online</span>
            </div>
            <button 
              onClick={onLogout}
              className="h-8 px-4 bg-slate-100 hover:bg-slate-200 border border-slate-200 text-slate-700 text-xs font-bold rounded-lg shadow-sm transition-all flex items-center gap-1.5"
              id="btn-logout"
            >
              <LogOut className="h-3.5 w-3.5 text-slate-500" />
              <span>LOGOUT</span>
            </button>
          </div>
        </header>

        {loading ? (
          <div className="flex-1 flex justify-center items-center">
            <div className="animate-spin rounded-full h-10 w-10 border-t-2 border-b-2 border-indigo-600"></div>
          </div>
        ) : (
          <div className="flex-1 overflow-y-auto p-8 space-y-6">
            {/* TAB: SYLLABUS */}
            {activeTab === 'syllabus' && (
              <>
                {/* Statistics Row */}
                <div className="grid grid-cols-1 md:grid-cols-3 gap-6 shrink-0">
                  <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-sm">
                    <p className="text-slate-500 text-[10px] font-bold uppercase tracking-wider mb-1">COMPLETED TOPICS</p>
                    <h3 className="text-2xl font-black text-slate-900">{completedCount} <span className="text-xs text-slate-400 font-bold">/ {totalTopics}</span></h3>
                    <div className="h-1 w-full bg-slate-100 mt-3 rounded-full overflow-hidden">
                      <div className="bg-emerald-500 h-full rounded-full" style={{ width: `${completionRate}%` }}></div>
                    </div>
                  </div>
                  <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-sm">
                    <p className="text-slate-500 text-[10px] font-bold uppercase tracking-wider mb-1">IN PROGRESS</p>
                    <h3 className="text-2xl font-black text-amber-600">{inProgressCount}</h3>
                    <p className="text-[10px] text-amber-600 font-bold mt-2 uppercase tracking-wider">REQUIRES ATTENTION</p>
                  </div>
                  <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-sm">
                    <p className="text-slate-500 text-[10px] font-bold uppercase tracking-wider mb-1">SYLLABUS PROGRESS</p>
                    <h3 className="text-2xl font-black text-indigo-600">{completionRate}%</h3>
                    <p className="text-[10px] text-indigo-600 font-bold mt-2 uppercase tracking-wider">TOTAL COVERAGE</p>
                  </div>
                </div>

                {/* Dashboard Content Grid */}
                <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
                  {/* Student Progress List */}
                  <div className="lg:col-span-2 space-y-4">
                    {/* Topic Filter */}
                    <div className="bg-white border border-slate-200 rounded-xl p-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 shadow-sm">
                      <div className="flex items-center space-x-2 text-slate-700">
                        <Filter className="h-4 w-4 text-indigo-600" />
                        <span className="font-bold text-xs uppercase tracking-wider">Filters & Selection</span>
                      </div>

                      <div className="flex flex-wrap gap-2">
                        {/* Subject Selector */}
                        <select 
                          value={filterSubject}
                          onChange={(e) => setFilterSubject(e.target.value)}
                          className="bg-slate-50 border border-slate-200 text-slate-700 text-[11px] font-bold rounded-lg px-2.5 py-1.5 focus:outline-none focus:ring-1 focus:ring-indigo-500"
                        >
                          <option value="All">All Subjects</option>
                          {subjects.map(s => <option key={s} value={s}>{s}</option>)}
                        </select>

                        {/* Status Selector */}
                        <select 
                          value={filterStatus}
                          onChange={(e) => setFilterStatus(e.target.value)}
                          className="bg-slate-50 border border-slate-200 text-slate-700 text-[11px] font-bold rounded-lg px-2.5 py-1.5 focus:outline-none focus:ring-1 focus:ring-indigo-500"
                        >
                          <option value="All">All Status</option>
                          <option value="completed">Completed</option>
                          <option value="in_progress">In Progress</option>
                          <option value="not_started">Not Started</option>
                        </select>
                      </div>
                    </div>

                    {filteredSyllabus.length === 0 ? (
                      <div className="bg-white border border-slate-200 rounded-xl p-8 text-center text-slate-400 font-bold text-sm shadow-sm">
                        No syllabus items match current filter criteria.
                      </div>
                    ) : (
                      <div className="space-y-3">
                        {filteredSyllabus.map((item) => {
                          const prog = getTopicProgress(item.id);
                          const status = prog ? prog.status : 'not_started';
                          const isSelected = selectedTopic?.id === item.id;

                          return (
                            <div 
                              key={item.id}
                              onClick={() => setSelectedTopic(item)}
                              className={`p-5 rounded-2xl border transition-all cursor-pointer flex items-center justify-between gap-4 ${
                                isSelected 
                                  ? 'border-indigo-600 bg-indigo-50/20 shadow-sm' 
                                  : 'border-slate-200 bg-white hover:border-slate-300 hover:bg-slate-50/20'
                              }`}
                            >
                              <div className="flex-1 min-w-0">
                                <span className="px-2 py-0.5 rounded bg-slate-100 text-slate-600 text-[9px] font-bold uppercase tracking-wider">
                                  {item.subject}
                                </span>
                                <h4 className="text-sm font-black text-slate-900 mt-1 truncate">{item.title}</h4>
                              </div>

                              <div className="flex items-center gap-3" onClick={e => e.stopPropagation()}>
                                <select
                                  disabled={updatingId === item.id}
                                  value={status}
                                  onChange={(e) => handleUpdateStatus(item.id, e.target.value as any)}
                                  className={`text-[10px] font-black uppercase rounded-lg px-3 py-1.5 focus:outline-none border border-slate-250 cursor-pointer ${
                                    status === 'completed' ? 'bg-emerald-50 text-emerald-700' :
                                    status === 'in_progress' ? 'bg-amber-50 text-amber-700' :
                                    'bg-slate-50 text-slate-600'
                                  }`}
                                >
                                  <option value="not_started">Not Started</option>
                                  <option value="in_progress">In Progress</option>
                                  <option value="completed">Completed</option>
                                </select>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>

                  {/* Right Detail Pane */}
                  <div className="lg:col-span-1 space-y-4">
                    {selectedTopic ? (
                      <div className="bg-white border border-slate-200 rounded-2xl p-6 shadow-sm space-y-6">
                        <div>
                          <span className="px-2 py-0.5 bg-indigo-50 text-indigo-600 text-[9px] font-bold uppercase tracking-wider rounded">
                            {selectedTopic.subject}
                          </span>
                          <h3 className="text-lg font-black text-slate-900 mt-2 leading-snug">{selectedTopic.title}</h3>
                          <p className="text-xs text-slate-500 font-bold mt-1 uppercase tracking-wider">Course Syllabus Detail</p>
                        </div>

                        <div className="space-y-1.5">
                          <h4 className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">Syllabus Description</h4>
                          <p className="text-slate-600 text-xs font-semibold leading-relaxed whitespace-pre-wrap">
                            {selectedTopic.description}
                          </p>
                        </div>

                        {selectedTopic.resources && (
                          <div className="space-y-2 pt-4 border-t border-slate-100">
                            <h4 className="text-[10px] font-bold text-slate-400 uppercase tracking-wider flex items-center gap-1">
                              <BookOpen className="h-3.5 w-3.5 text-indigo-500" /> Reference Material
                            </h4>
                            <p className="text-slate-600 text-xs font-semibold leading-relaxed whitespace-pre-wrap bg-slate-50/60 p-4 rounded-xl border border-slate-100">
                              {selectedTopic.resources}
                            </p>
                          </div>
                        )}

                        <div className="pt-4 border-t border-slate-100">
                          <h4 className="text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-2.5">Grades & Performance</h4>
                          {getTopicProgress(selectedTopic.id)?.grade || getTopicProgress(selectedTopic.id)?.feedback ? (
                            <div className="bg-indigo-900 rounded-xl shadow-md p-5 text-white space-y-3">
                              {getTopicProgress(selectedTopic.id)?.grade && (
                                <div>
                                  <div className="text-[9px] text-indigo-300 font-bold uppercase tracking-wider">Evaluation Grade</div>
                                  <div className="text-2xl font-black text-white mt-0.5">
                                    {getTopicProgress(selectedTopic.id)?.grade}
                                  </div>
                                </div>
                              )}
                              {getTopicProgress(selectedTopic.id)?.feedback && (
                                <div>
                                  <div className="text-[9px] text-indigo-300 font-bold uppercase tracking-wider">Instructor Remarks</div>
                                  <p className="text-xs text-slate-200 font-medium leading-relaxed mt-1 italic">
                                    "{getTopicProgress(selectedTopic.id)?.feedback}"
                                  </p>
                                </div>
                              )}
                            </div>
                          ) : (
                            <div className="text-[11px] font-bold text-slate-400 p-4 border border-dashed border-slate-200 rounded-lg text-center">
                              NO EVALUATION ASSIGNED YET
                            </div>
                          )}
                        </div>
                      </div>
                    ) : (
                      <div className="bg-white border border-slate-200 rounded-xl shadow-sm p-8 text-center">
                        <BookOpen className="h-8 w-8 text-slate-300 mx-auto mb-2" />
                        <p className="text-slate-400 text-xs font-bold uppercase tracking-wider">Select a syllabus topic to inspect resources.</p>
                      </div>
                    )}
                  </div>
                </div>
              </>
            )}

            {/* TAB: FEES & PAYMENTS */}
            {activeTab === 'fees' && (
              <div className="space-y-6">
                {/* Fees Overview Card */}
                <div className="bg-white border border-slate-200 shadow-sm rounded-3xl p-6 flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
                  <div>
                    <h3 className="text-xl font-black text-slate-900">Total Outstanding Balance</h3>
                    <p className="text-xs text-slate-500 font-bold mt-1 uppercase tracking-wider">Required Payments for Today</p>
                  </div>
                  <div className="flex items-center gap-4">
                    <span className="text-3xl font-black text-rose-600 bg-rose-50 px-4 py-2 rounded-2xl">
                      ₹{feesList.filter(f => f.status === 'unpaid').reduce((acc, curr) => acc + curr.amount, 0).toFixed(2)}
                    </span>
                  </div>
                </div>

                {/* Ledger & Outstanding Invoices */}
                <div className="bg-white border border-slate-200 shadow-sm rounded-3xl p-6">
                  <div>
                    <h3 className="text-lg font-bold text-slate-900">My Invoices Ledger</h3>
                    <p className="text-xs text-slate-500 font-semibold mt-1">Review pending payments and transaction receipts.</p>
                  </div>

                  {feesList.length === 0 ? (
                    <div className="text-center py-16 text-slate-400 font-bold border border-dashed border-slate-200 rounded-3xl mt-6">
                      No invoices are assigned to you.
                    </div>
                  ) : (
                    <div className="overflow-x-auto mt-6 border border-slate-150 rounded-2xl">
                      <table className="min-w-full divide-y divide-slate-100">
                        <thead className="bg-slate-50/50">
                          <tr>
                            <th className="px-6 py-3.5 text-left text-[10px] font-bold text-slate-400 uppercase tracking-wider">Description</th>
                            <th className="px-6 py-3.5 text-left text-[10px] font-bold text-slate-400 uppercase tracking-wider">Amount</th>
                            <th className="px-6 py-3.5 text-left text-[10px] font-bold text-slate-400 uppercase tracking-wider">Due Date</th>
                            <th className="px-6 py-3.5 text-left text-[10px] font-bold text-slate-400 uppercase tracking-wider">Status</th>
                            <th className="px-6 py-3.5 text-left text-[10px] font-bold text-slate-400 uppercase tracking-wider">Details / Actions</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100 bg-white">
                          {feesList.map((fee) => (
                            <tr key={fee.id} className="hover:bg-slate-50/50">
                              <td className="px-6 py-4 text-sm font-bold text-slate-900">
                                {fee.description}
                              </td>
                              <td className="px-6 py-4 whitespace-nowrap text-sm font-black text-slate-900">
                                ₹{fee.amount.toFixed(2)}
                              </td>
                              <td className="px-6 py-4 whitespace-nowrap text-sm font-semibold text-slate-500">
                                {new Date(fee.dueDate).toLocaleDateString(undefined, { dateStyle: 'medium' })}
                              </td>
                              <td className="px-6 py-4 whitespace-nowrap text-sm">
                                <span className={`inline-flex items-center px-2.5 py-1 rounded-full text-xs font-bold ${
                                  fee.status === 'paid'
                                    ? 'bg-emerald-100 text-emerald-800'
                                    : 'bg-rose-100 text-rose-800'
                                }`}>
                                  {fee.status.toUpperCase()}
                                </span>
                              </td>
                              <td className="px-6 py-4 text-sm">
                                {fee.status === 'paid' ? (
                                  <div className="text-xs text-slate-500">
                                    <div className="font-bold text-slate-700 font-mono">Receipt: {fee.transactionId}</div>
                                    <div className="opacity-75">{new Date(fee.paidAt || '').toLocaleString(undefined, { dateStyle: 'short', timeStyle: 'short' })}</div>
                                  </div>
                                ) : (
                                  <button
                                    onClick={() => {
                                      setShowPaymentModal(fee);
                                      setPayMethod('upi');
                                      setPaymentStep('form');
                                      setPayCardNumber('');
                                      setPayExpiry('');
                                      setPayCVV('');
                                      setPayName(user.name);
                                      setUpiTxRef('');
                                      setPaymentError(null);
                                    }}
                                    className="px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-xs rounded-xl transition-all shadow-sm flex items-center space-x-1"
                                  >
                                    <CreditCard className="h-3.5 w-3.5" />
                                    <span>Pay Invoice</span>
                                  </button>
                                )}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>
              </div>
            )}
          </div>
        )}
      </main>

      {/* Simulated Payment Gateway Modal */}
      {showPaymentModal && (
        <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-sm flex items-center justify-center p-4 z-50 animate-fadeIn">
          <div className="bg-white rounded-3xl shadow-2xl border border-slate-100 w-full max-w-md overflow-hidden relative">
            {/* Header */}
            <div className="bg-indigo-900 p-6 text-white flex items-center justify-between">
              <div className="flex items-center gap-2">
                <ShieldCheck className="h-5 w-5 text-indigo-300" />
                <div>
                  <h4 className="font-black text-sm uppercase tracking-wider">THIK Secure Gateway</h4>
                  <p className="text-[10px] opacity-75 font-semibold">256-bit Encrypted Session</p>
                </div>
              </div>
              <button
                onClick={() => setShowPaymentModal(null)}
                className="text-white/60 hover:text-white text-lg font-bold p-1 transition-colors"
              >
                &times;
              </button>
            </div>

            {paymentStep === 'form' && (
              <div className="p-6 space-y-4">
                {/* Method Tabs */}
                <div className="flex bg-slate-100 p-1 rounded-xl gap-1">
                  <button
                    type="button"
                    onClick={() => setPayMethod('upi')}
                    className={`flex-1 py-2 text-xs font-bold rounded-lg transition-all ${
                      payMethod === 'upi' ? 'bg-white text-indigo-900 shadow-sm' : 'text-slate-500 hover:text-slate-700'
                    }`}
                  >
                    📱 UPI / QR Code
                  </button>
                  <button
                    type="button"
                    onClick={() => setPayMethod('card')}
                    className={`flex-1 py-2 text-xs font-bold rounded-lg transition-all ${
                      payMethod === 'card' ? 'bg-white text-indigo-900 shadow-sm' : 'text-slate-500 hover:text-slate-700'
                    }`}
                  >
                    💳 Debit / Credit Card
                  </button>
                </div>

                {paymentError && (
                  <div className="p-3.5 bg-rose-50 border border-rose-100 rounded-xl text-rose-700 text-xs font-bold">
                    {paymentError}
                  </div>
                )}

                {/* Invoice Summary */}
                <div className="bg-slate-50 p-4 rounded-2xl border border-slate-100 flex justify-between items-center">
                  <div>
                    <div className="text-[10px] text-slate-400 font-bold uppercase tracking-wider">Invoice</div>
                    <div className="text-sm font-bold text-slate-800">{showPaymentModal.description}</div>
                  </div>
                  <div className="text-right">
                    <div className="text-[10px] text-slate-400 font-bold uppercase tracking-wider">Amount Due</div>
                    <div className="text-lg font-black text-slate-900">₹{showPaymentModal.amount.toFixed(2)}</div>
                  </div>
                </div>

                {/* UPI METHOD */}
                {payMethod === 'upi' && (
                  <form onSubmit={handlePayFee} className="space-y-4">
                    {/* One-tap UPI App Buttons */}
                    <div>
                      <p className="text-[10px] font-bold text-slate-400 uppercase tracking-widest mb-2">Pay Instantly via App</p>
                      <div className="grid grid-cols-2 gap-2">
                        {[
                          { name: 'Google Pay', color: 'from-white to-slate-50 border-slate-200', textColor: 'text-slate-800', emoji: '🔵', app: 'gpay' },
                          { name: 'PhonePe', color: 'from-purple-50 to-purple-100 border-purple-200', textColor: 'text-purple-900', emoji: '🟣', app: 'phonepe' },
                          { name: 'Paytm', color: 'from-blue-50 to-blue-100 border-blue-200', textColor: 'text-blue-900', emoji: '🔷', app: 'paytm' },
                          { name: 'BHIM UPI', color: 'from-orange-50 to-orange-100 border-orange-200', textColor: 'text-orange-900', emoji: '🇮🇳', app: 'bhim' },
                        ].map(({ name, color, textColor, emoji, app }) => {
                          const upiUrl = `upi://pay?pa=tecnolife45-1@oksbi&pn=Tecno+Life&am=${showPaymentModal.amount.toFixed(2)}&cu=INR&tn=${encodeURIComponent(showPaymentModal.description)}`;
                          return (
                            <a
                              key={app}
                              href={upiUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className={`flex items-center gap-2 px-3 py-2.5 rounded-xl border bg-gradient-to-br ${color} ${textColor} font-bold text-xs transition-all hover:shadow-md active:scale-95`}
                            >
                              <span className="text-base">{emoji}</span>
                              <span>{name}</span>
                            </a>
                          );
                        })}
                      </div>
                      <p className="text-[10px] text-slate-400 mt-2 text-center">Tapping will open your UPI app with amount pre-filled</p>
                    </div>

                    {/* Divider */}
                    <div className="flex items-center gap-3">
                      <div className="flex-1 h-px bg-slate-200" />
                      <span className="text-[10px] text-slate-400 font-bold uppercase tracking-wider">Or Scan QR</span>
                      <div className="flex-1 h-px bg-slate-200" />
                    </div>

                    {/* QR Code */}
                    <div className="flex flex-col items-center justify-center border border-slate-200 rounded-2xl p-4 bg-white gap-2">
                      <img
                        src="/assets/upi_qr.jpg"
                        alt="Tecno Life UPI QR Code"
                        className="w-44 h-44 object-contain rounded-xl border border-slate-100 shadow-sm"
                      />
                      <div className="text-center">
                        <p className="text-sm font-black text-slate-800">Tecno Life</p>
                        <p className="text-[10px] text-slate-500 mt-0.5">Punjab National Bank · 7487</p>
                        <div className="mt-1.5 inline-flex bg-indigo-50 border border-indigo-100 px-3 py-1 rounded-lg">
                          <span className="text-xs font-black text-indigo-700 font-mono">tecnolife45-1@oksbi</span>
                        </div>
                      </div>
                    </div>

                    {/* Transaction Ref */}
                    <div>
                      <label className="block text-[10px] font-bold text-slate-500 uppercase tracking-wider mb-1.5">
                        Enter UPI Transaction Reference ID (after paying)
                      </label>
                      <input
                        type="text"
                        required
                        pattern="\d{12}"
                        maxLength={12}
                        placeholder="12-digit Ref No. shown in your UPI app"
                        value={upiTxRef}
                        onChange={(e) => setUpiTxRef(e.target.value.replace(/\D/g, ''))}
                        className="block w-full px-3.5 py-2.5 border border-slate-200 rounded-xl focus:ring-2 focus:ring-indigo-500 focus:outline-none text-xs text-slate-900 font-semibold font-mono"
                      />
                      <p className="text-[10px] text-slate-400 mt-1">Open your UPI app → Transactions → copy the 12-digit reference number.</p>
                    </div>

                    <button
                      type="submit"
                      className="w-full py-3 px-4 bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-sm rounded-xl transition-all shadow-md flex items-center justify-center space-x-2"
                    >
                      <ShieldCheck className="h-4 w-4" />
                      <span>Confirm UPI Payment</span>
                    </button>
                  </form>
                )}

                {/* CARD METHOD */}
                {payMethod === 'card' && (
                  <form onSubmit={handlePayFee} className="space-y-4">
                    <div>
                      <label className="block text-[10px] font-bold text-slate-500 uppercase tracking-wider mb-1">Cardholder Name</label>
                      <input
                        type="text"
                        required
                        value={payName}
                        onChange={(e) => setPayName(e.target.value)}
                        className="block w-full px-3.5 py-2.5 border border-slate-200 rounded-xl focus:ring-2 focus:ring-indigo-500 focus:outline-none text-xs text-slate-900 font-semibold"
                      />
                    </div>

                    <div>
                      <label className="block text-[10px] font-bold text-slate-500 uppercase tracking-wider mb-1">Card Number</label>
                      <input
                        type="text"
                        required
                        pattern="\d{16}"
                        maxLength={16}
                        placeholder="4111 2222 3333 4444"
                        value={payCardNumber}
                        onChange={(e) => setPayCardNumber(e.target.value.replace(/\D/g, ''))}
                        className="block w-full px-3.5 py-2.5 border border-slate-200 rounded-xl focus:ring-2 focus:ring-indigo-500 focus:outline-none text-xs text-slate-900 font-semibold font-mono"
                      />
                    </div>

                    <div className="grid grid-cols-2 gap-4">
                      <div>
                        <label className="block text-[10px] font-bold text-slate-500 uppercase tracking-wider mb-1">Expiry Date</label>
                        <input
                          type="text"
                          required
                          placeholder="MM/YY"
                          pattern="\d\d/\d\d"
                          maxLength={5}
                          value={payExpiry}
                          onChange={(e) => {
                            let val = e.target.value;
                            if (val.length === 2 && !val.includes('/')) val += '/';
                            setPayExpiry(val);
                          }}
                          className="block w-full px-3.5 py-2.5 border border-slate-200 rounded-xl focus:ring-2 focus:ring-indigo-500 focus:outline-none text-xs text-slate-900 font-semibold font-mono"
                        />
                      </div>
                      <div>
                        <label className="block text-[10px] font-bold text-slate-500 uppercase tracking-wider mb-1">CVV / CVN</label>
                        <input
                          type="password"
                          required
                          pattern="\d{3}"
                          maxLength={3}
                          placeholder="123"
                          value={payCVV}
                          onChange={(e) => setPayCVV(e.target.value.replace(/\D/g, ''))}
                          className="block w-full px-3.5 py-2.5 border border-slate-200 rounded-xl focus:ring-2 focus:ring-indigo-500 focus:outline-none text-xs text-slate-900 font-semibold font-mono"
                        />
                      </div>
                    </div>

                    <button
                      type="submit"
                      className="w-full py-3 px-4 bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-sm rounded-xl transition-all shadow-md flex items-center justify-center space-x-2"
                    >
                      <ShieldCheck className="h-4 w-4" />
                      <span>Authorize Card Payment</span>
                    </button>
                  </form>
                )}
              </div>
            )}

            {paymentStep === 'processing' && (
              <div className="p-12 text-center space-y-4">
                <div className="animate-spin rounded-full h-12 w-12 border-t-2 border-b-2 border-indigo-600 mx-auto" />
                <p className="text-sm font-bold text-slate-700">Verifying card authenticity...</p>
                <p className="text-xs text-slate-400">Please do not refresh or close this tab.</p>
              </div>
            )}

            {paymentStep === 'success' && paidFeeDetails && (
              <div className="p-6 text-center space-y-6">
                <div className="w-16 h-16 bg-emerald-100 text-emerald-600 rounded-full flex items-center justify-center mx-auto shadow-sm">
                  <CheckCircle2 className="h-8 w-8" />
                </div>

                <div>
                  <h4 className="text-lg font-black text-slate-900">Payment Successful</h4>
                  <p className="text-xs text-slate-500 mt-1">Your payment receipt has been issued.</p>
                </div>

                <div className="border-t border-b border-slate-100 py-4 space-y-2 text-xs font-semibold text-slate-600 text-left">
                  <div className="flex justify-between">
                    <span>Invoice:</span>
                    <span className="font-bold text-slate-900">{paidFeeDetails.description}</span>
                  </div>
                  <div className="flex justify-between">
                    <span>Amount Paid:</span>
                    <span className="font-extrabold text-slate-900">₹{paidFeeDetails.amount.toFixed(2)}</span>
                  </div>
                  <div className="flex justify-between">
                    <span>Transaction ID:</span>
                    <span className="font-mono text-indigo-600 font-bold">{paidFeeDetails.transactionId}</span>
                  </div>
                  <div className="flex justify-between">
                    <span>Date & Time:</span>
                    <span>{new Date(paidFeeDetails.paidAt).toLocaleString()}</span>
                  </div>
                </div>

                <button
                  onClick={() => setShowPaymentModal(null)}
                  className="w-full py-3 px-4 bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-sm rounded-xl transition-all shadow-md"
                >
                  Return to Invoices Ledger
                </button>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
