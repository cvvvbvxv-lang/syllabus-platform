/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect, useRef } from 'react';
import { 
  LogOut, GraduationCap, Plus, Trash2, BookOpen, UserPlus, 
  Search, ClipboardCheck, Award, MessageSquare, BookOpenCheck, ExternalLink,
  ChevronRight, Users, CheckCircle2, Clock, AlertCircle,
  CreditCard, Printer, Download, Upload, RefreshCw, User
} from 'lucide-react';
import { motion } from 'motion/react';
import { Student, Syllabus, Progress, Fee } from '../types';
import { apiFetch } from '../lib/api';

// Code39 barcode encoding mapping
const CODE39_MAP: Record<string, string> = {
  '0': '000110100', '1': '100100001', '2': '001100001', '3': '101100000',
  '4': '000110001', '5': '100110000', '6': '001110000', '7': '000100101',
  '8': '100100100', '9': '001100100', 'A': '100001001', 'B': '001001001',
  'C': '101001000', 'D': '000011001', 'E': '100011000', 'F': '001011000',
  'G': '000001101', 'H': '100001100', 'I': '001001100', 'J': '000011100',
  'K': '100000011', 'L': '001000011', 'M': '101000010', 'N': '000010011',
  'O': '100010010', 'P': '001010010', 'Q': '000000111', 'R': '100000110',
  'S': '001000110', 'T': '000010110', 'U': '110000001', 'V': '011000001',
  'W': '111000000', 'X': '010010001', 'Y': '110010000', 'Z': '011010000',
  '-': '010000101', '.': '110000100', ' ': '011000100', '*': '010010100',
  '$': '010101000', '/': '010100010', '+': '010001010', '%': '000101010'
};

function Barcode({ value }: { value: string }) {
  const sanitized = value.toUpperCase().replace(/[^0-9A-Z\-.$/+% ]/g, '');
  const data = sanitized ? `*${sanitized}*` : '*EMPTY*';
  
  // Calculate bars
  const bars: { type: 'bar' | 'space'; width: number }[] = [];
  
  for (let i = 0; i < data.length; i++) {
    const char = data[i];
    const pattern = CODE39_MAP[char] || CODE39_MAP['*'];
    
    for (let j = 0; j < pattern.length; j++) {
      const isBar = j % 2 === 0;
      const isWide = pattern[j] === '1';
      bars.push({
        type: isBar ? 'bar' : 'space',
        width: isWide ? 3 : 1
      });
    }
    
    // Inter-character gap (narrow space)
    if (i < data.length - 1) {
      bars.push({ type: 'space', width: 1 });
    }
  }

  // Calculate total width
  let totalWidth = 0;
  bars.forEach(b => { totalWidth += b.width; });

  let currentX = 0;

  return (
    <div className="flex flex-col items-center justify-center bg-white p-2 rounded-xl border border-slate-100 shadow-sm">
      <svg
        viewBox={`0 0 ${totalWidth} 40`}
        className="w-full h-8"
        preserveAspectRatio="none"
      >
        {bars.map((bar, idx) => {
          const w = bar.width;
          const x = currentX;
          currentX += w;
          if (bar.type === 'bar') {
            return (
              <rect
                key={idx}
                x={x}
                y={0}
                width={w}
                height={40}
                fill="#000"
              />
            );
          }
          return null;
        })}
      </svg>
      <span className="text-[8px] font-mono tracking-[0.25em] text-slate-500 mt-1 font-extrabold uppercase">
        {sanitized || 'NO ID'}
      </span>
    </div>
  );
}

interface TeacherDashboardProps {
  user: any;
  token: string;
  onLogout: () => void;
}

export default function TeacherDashboard({ user, token, onLogout }: TeacherDashboardProps) {
  const [activeTab, setActiveTab] = useState<'students' | 'syllabus' | 'grades' | 'idcards' | 'fees'>('students');
  const [students, setStudents] = useState<Student[]>([]);
  const [syllabus, setSyllabus] = useState<Syllabus[]>([]);
  const [progress, setProgress] = useState<Progress[]>([]);
  const [fees, setFees] = useState<Fee[]>([]);
  const [loading, setLoading] = useState(true);

  // Forms states
  const [stuName, setStuName] = useState('');
  const [stuId, setStuId] = useState('');
  const [stuPass, setStuPass] = useState('');
  const [stuClass, setStuClass] = useState('');

  const [sylSubject, setSylSubject] = useState('');
  const [sylTitle, setSylTitle] = useState('');
  const [sylDesc, setSylDesc] = useState('');
  const [sylRes, setSylRes] = useState('');

  const [feeStudentId, setFeeStudentId] = useState('');
  const [feeAmount, setFeeAmount] = useState('');
  const [feeDescription, setFeeDescription] = useState('');
  const [feeDueDate, setFeeDueDate] = useState('');

  const [selectedStudent, setSelectedStudent] = useState<Student | null>(null);
  const [gradeInput, setGradeInput] = useState<{ [syllabusId: string]: string }>({});
  const [feedbackInput, setFeedbackInput] = useState<{ [syllabusId: string]: string }>({});

  const [submitting, setSubmitting] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const [selectedCardStudent, setSelectedCardStudent] = useState<Student | null>(null);
  const [cardTheme, setCardTheme] = useState<'indigo' | 'emerald' | 'rose' | 'slate' | 'amber'>('indigo');

  const loadAllData = async () => {
    try {
      const [stuRes, sylRes, progRes, feesRes] = await Promise.all([
        apiFetch('/api/teacher/students', { headers: { 'Authorization': `Bearer ${token}` } }),
        apiFetch('/api/syllabus', { headers: { 'Authorization': `Bearer ${token}` } }),
        apiFetch('/api/progress', { headers: { 'Authorization': `Bearer ${token}` } }),
        apiFetch('/api/teacher/fees', { headers: { 'Authorization': `Bearer ${token}` } })
      ]);

      if (stuRes.ok && sylRes.ok && progRes.ok && feesRes.ok) {
        const stuData = await stuRes.json();
        const sylData = await sylRes.json();
        const progData = await progRes.json();
        const feesData = await feesRes.json();
        setStudents(stuData);
        setSyllabus(sylData);
        setProgress(progData);
        setFees(feesData);
      }
    } catch (err) {
      console.error('Error loading teacher dashboard data:', err);
    } finally {
      setLoading(false);
    }
  };

  // Handle assign fee
  const handleAssignFee = async (e: React.FormEvent) => {
    e.preventDefault();
    setActionError(null);
    setSubmitting(true);

    try {
      const res = await apiFetch('/api/teacher/fees', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`
        },
        body: JSON.stringify({
          studentId: feeStudentId,
          amount: Number(feeAmount),
          description: feeDescription.trim(),
          dueDate: feeDueDate
        })
      });

      if (res.ok) {
        const newFee = await res.json();
        setFees(prev => [newFee, ...prev]);
        setFeeStudentId('');
        setFeeAmount('');
        setFeeDescription('');
        setFeeDueDate('');
      } else {
        const data = await res.json();
        setActionError(data.error || 'Failed to assign fee');
      }
    } catch (err: any) {
      setActionError(err.message);
    } finally {
      setSubmitting(false);
    }
  };

  // Handle delete fee
  const handleDeleteFee = async (id: string) => {
    if (!confirm('Are you sure you want to delete this fee entry?')) return;
    try {
      const res = await apiFetch(`/api/teacher/fees/${id}`, {
        method: 'DELETE',
        headers: { 'Authorization': `Bearer ${token}` }
      });
      if (res.ok) {
        setFees(prev => prev.filter(f => f.id !== id));
      }
    } catch (err) {
      console.error('Failed to delete fee item', err);
    }
  };

  useEffect(() => {
    loadAllData();
  }, [token]);

  // Handle register student
  const handleRegisterStudent = async (e: React.FormEvent) => {
    e.preventDefault();
    setActionError(null);
    setSubmitting(true);

    try {
      const res = await apiFetch('/api/teacher/students', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`
        },
        body: JSON.stringify({
          studentId: stuId.toUpperCase().trim(),
          name: stuName.trim(),
          passcode: stuPass.trim(),
          className: stuClass.trim()
        })
      });

      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to register student');

      setStudents(prev => [...prev, data]);
      // Reset form
      setStuName('');
      setStuId('');
      setStuPass('');
      setStuClass('');
    } catch (err: any) {
      setActionError(err.message);
    } finally {
      setSubmitting(false);
    }
  };

  // Handle delete student
  const handleDeleteStudent = async (id: string) => {
    if (!confirm('Are you sure you want to delete this student and revoke their access?')) return;
    try {
      const res = await apiFetch(`/api/teacher/students/${id}`, {
        method: 'DELETE',
        headers: { 'Authorization': `Bearer ${token}` }
      });
      if (res.ok) {
        setStudents(prev => prev.filter(s => s.studentId !== id));
        if (selectedStudent?.studentId === id) setSelectedStudent(null);
      }
    } catch (err) {
      console.error('Failed to delete student', err);
    }
  };

  // Handle add syllabus topic
  const handleAddSyllabus = async (e: React.FormEvent) => {
    e.preventDefault();
    setActionError(null);
    setSubmitting(true);

    try {
      const res = await apiFetch('/api/teacher/syllabus', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`
        },
        body: JSON.stringify({
          subject: sylSubject.trim(),
          title: sylTitle.trim(),
          description: sylDesc.trim(),
          resources: sylRes.trim()
        })
      });

      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to save topic');

      setSyllabus(prev => [...prev, data]);
      // Reset form
      setSylSubject('');
      setSylTitle('');
      setSylDesc('');
      setSylRes('');
    } catch (err: any) {
      setActionError(err.message);
    } finally {
      setSubmitting(false);
    }
  };

  // Handle delete syllabus
  const handleDeleteSyllabus = async (id: string) => {
    if (!confirm('Are you sure you want to delete this syllabus topic? This will also remove student progress/grades for this topic.')) return;
    try {
      const res = await apiFetch(`/api/teacher/syllabus/${id}`, {
        method: 'DELETE',
        headers: { 'Authorization': `Bearer ${token}` }
      });
      if (res.ok) {
        setSyllabus(prev => prev.filter(s => s.id !== id));
      }
    } catch (err) {
      console.error('Failed to delete syllabus item', err);
    }
  };

  // Handle assign grade and comments
  const handleAssignGrade = async (studentId: string, syllabusId: string) => {
    const grade = gradeInput[syllabusId] || '';
    const feedback = feedbackInput[syllabusId] || '';

    try {
      const res = await apiFetch('/api/teacher/grades', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`
        },
        body: JSON.stringify({ studentId, syllabusId, grade, feedback })
      });

      if (res.ok) {
        const updatedProg = await res.json();
        setProgress(prev => {
          const index = prev.findIndex(p => p.studentId === studentId && p.syllabusId === syllabusId);
          if (index > -1) {
            const copy = [...prev];
            copy[index] = updatedProg;
            return copy;
          } else {
            return [...prev, updatedProg];
          }
        });
        alert('Grade and remarks updated successfully!');
      } else {
        const data = await res.json();
        alert(data.error || 'Failed to update grade');
      }
    } catch (err) {
      console.error('Failed to submit grade', err);
    }
  };

  // Pre-populate input states when a student is selected
  const handleSelectStudent = (student: Student) => {
    setSelectedStudent(student);
    const initialGrade: { [key: string]: string } = {};
    const initialFeedback: { [key: string]: string } = {};

    syllabus.forEach(item => {
      const prog = progress.find(p => p.studentId === student.studentId && p.syllabusId === item.id);
      initialGrade[item.id] = prog?.grade || '';
      initialFeedback[item.id] = prog?.feedback || '';
    });

    setGradeInput(initialGrade);
    setFeedbackInput(initialFeedback);
  };

  const getStudentCompletionRate = (studentId: string) => {
    const studentProgs = progress.filter(p => p.studentId === studentId);
    const completed = studentProgs.filter(p => p.status === 'completed').length;
    return syllabus.length > 0 ? Math.round((completed / syllabus.length) * 100) : 0;
  };

  // Photo upload for ID Card
  const handlePhotoUpload = async (e: React.ChangeEvent<HTMLInputElement>, studentId: string) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (file.size > 2 * 1024 * 1024) {
      alert('Photo must be less than 2MB');
      return;
    }

    const reader = new FileReader();
    reader.onload = async () => {
      const base64 = reader.result as string;
      try {
        const res = await apiFetch(`/api/teacher/students/${studentId}/photo`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'Authorization': `Bearer ${token}`
          },
          body: JSON.stringify({ photo: base64 })
        });

        if (res.ok) {
          setStudents(prev => prev.map(s => {
            if (s.studentId === studentId) {
              return { ...s, photo: base64 };
            }
            return s;
          }));
          if (selectedCardStudent?.studentId === studentId) {
            setSelectedCardStudent(prev => prev ? { ...prev, photo: base64 } : null);
          }
          alert('Photo uploaded successfully!');
        } else {
          const data = await res.json();
          alert(data.error || 'Failed to upload photo');
        }
      } catch (err) {
        console.error('Failed to upload photo:', err);
        alert('An error occurred while uploading photo');
      }
    };
    reader.readAsDataURL(file);
  };

  // Remove photo for ID Card
  const handleRemovePhoto = async (studentId: string) => {
    if (!confirm("Are you sure you want to remove this student's photo?")) return;
    try {
      const res = await apiFetch(`/api/teacher/students/${studentId}/photo`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`
        },
        body: JSON.stringify({ photo: "" })
      });

      if (res.ok) {
        setStudents(prev => prev.map(s => {
          if (s.studentId === studentId) {
            return { ...s, photo: undefined };
          }
          return s;
        }));
        if (selectedCardStudent?.studentId === studentId) {
          setSelectedCardStudent(prev => prev ? { ...prev, photo: undefined } : null);
        }
        alert('Photo removed successfully!');
      } else {
        const data = await res.json();
        alert(data.error || 'Failed to remove photo');
      }
    } catch (err) {
      console.error('Failed to remove photo:', err);
      alert('An error occurred while removing photo');
    }
  };

  // Printing the ID Card in isolated printable view
  const handlePrintCard = (student: Student) => {
    const printWindow = window.open('', '_blank');
    if (!printWindow) {
      alert('Pop-up blocker is active. Please enable pop-ups for this site to print ID cards.');
      return;
    }

    const cardEl = document.getElementById(`id-card-${student.studentId}`);
    if (!cardEl) return;

    const styles = Array.from(document.querySelectorAll('style, link[rel="stylesheet"]'))
      .map(el => el.outerHTML)
      .join('\n');

    printWindow.document.write(`
      <html>
        <head>
          <title>Student ID Card - ${student.name}</title>
          ${styles}
          <style>
            body {
              margin: 0;
              padding: 0;
              display: flex;
              justify-content: center;
              align-items: center;
              background-color: #fff;
              min-height: 100vh;
              -webkit-print-color-adjust: exact;
              print-color-adjust: exact;
            }
            @page {
              size: portrait;
              margin: 0;
            }
          </style>
        </head>
        <body>
          <div style="padding: 40px; display: flex; justify-content: center; align-items: center;">
            ${cardEl.outerHTML}
          </div>
          <script>
            window.onload = function() {
              setTimeout(function() {
                window.print();
                window.close();
              }, 500);
            };
          </script>
        </body>
      </html>
    `);
    printWindow.document.close();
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
              onClick={() => setActiveTab('students')}
              className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-md text-xs font-bold uppercase tracking-wider transition-colors text-left ${
                activeTab === 'students' ? 'bg-indigo-600 text-white' : 'text-slate-400 hover:text-white hover:bg-slate-800'
              }`}
            >
              <Users className="h-4 w-4" />
              <span>Student Roster ({students.length})</span>
            </button>
            <button
              onClick={() => setActiveTab('syllabus')}
              className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-md text-xs font-bold uppercase tracking-wider transition-colors text-left ${
                activeTab === 'syllabus' ? 'bg-indigo-600 text-white' : 'text-slate-400 hover:text-white hover:bg-slate-800'
              }`}
            >
              <BookOpenCheck className="h-4 w-4" />
              <span>Syllabus ({syllabus.length})</span>
            </button>
            <button
              onClick={() => setActiveTab('grades')}
              className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-md text-xs font-bold uppercase tracking-wider transition-colors text-left ${
                activeTab === 'grades' ? 'bg-indigo-600 text-white' : 'text-slate-400 hover:text-white hover:bg-slate-800'
              }`}
            >
              <Award className="h-4 w-4" />
              <span>Grades & Remarks</span>
            </button>
            <button
              onClick={() => setActiveTab('idcards')}
              className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-md text-xs font-bold uppercase tracking-wider transition-colors text-left ${
                activeTab === 'idcards' ? 'bg-indigo-600 text-white' : 'text-slate-400 hover:text-white hover:bg-slate-800'
              }`}
            >
              <CreditCard className="h-4 w-4" />
              <span>ID Card Generator</span>
            </button>
            <button
              onClick={() => setActiveTab('fees')}
              className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-md text-xs font-bold uppercase tracking-wider transition-colors text-left ${
                activeTab === 'fees' ? 'bg-indigo-600 text-white' : 'text-slate-400 hover:text-white hover:bg-slate-800'
              }`}
            >
              <CreditCard className="h-4 w-4" />
              <span>Fees & Invoices ({fees.length})</span>
            </button>
          </nav>
          
          <div className="mt-auto bg-slate-800 rounded-xl p-4">
            <p className="text-[9px] font-bold text-slate-400 mb-1 uppercase tracking-widest">EDUCATOR</p>
            <p className="text-sm text-white font-bold">{user.name}</p>
            <p className="text-[10px] text-indigo-400 mt-2 font-mono truncate">{user.email}</p>
          </div>
        </div>
      </aside>

      {/* Main Content Area */}
      <main className="flex-1 flex flex-col overflow-hidden">
        {/* Header */}
        <header className="h-16 bg-white border-b border-slate-200 flex items-center justify-between px-8 shrink-0">
          <div className="flex flex-col">
            <h1 className="text-sm font-black text-slate-900 uppercase tracking-wider">Educator Control Tower</h1>
            <p className="text-[10px] text-slate-500 font-bold uppercase tracking-wider">Manage Courseware, Syllabus, & Evaluation Matrix</p>
          </div>
          <div className="flex items-center gap-4">
            <div className="h-8 px-3 bg-indigo-50 border border-indigo-200 rounded-full flex items-center gap-2">
              <div className="w-2 h-2 bg-indigo-500 rounded-full animate-pulse"></div>
              <span className="text-[10px] font-bold text-indigo-700 uppercase tracking-wider">Secure Cloud Storage Activated</span>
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
            {/* Mobile Navigation Tabs */}
            <div className="flex md:hidden bg-slate-100 p-1 rounded-lg border border-slate-200 mb-4">
              <button
                onClick={() => setActiveTab('students')}
                className={`flex-1 py-2 text-center text-[10px] font-bold rounded-md ${activeTab === 'students' ? 'bg-white text-indigo-600 shadow-sm font-extrabold' : 'text-slate-500'}`}
              >
                ROSTER
              </button>
              <button
                onClick={() => setActiveTab('syllabus')}
                className={`flex-1 py-2 text-center text-[10px] font-bold rounded-md ${activeTab === 'syllabus' ? 'bg-white text-indigo-600 shadow-sm font-extrabold' : 'text-slate-500'}`}
              >
                SYLLABUS
              </button>
              <button
                onClick={() => setActiveTab('grades')}
                className={`flex-1 py-2 text-center text-[10px] font-bold rounded-md ${activeTab === 'grades' ? 'bg-white text-indigo-600 shadow-sm font-extrabold' : 'text-slate-500'}`}
              >
                EVALUATION
              </button>
              <button
                onClick={() => setActiveTab('idcards')}
                className={`flex-1 py-2 text-center text-[10px] font-bold rounded-md ${activeTab === 'idcards' ? 'bg-white text-indigo-600 shadow-sm font-extrabold' : 'text-slate-500'}`}
              >
                ID CARDS
              </button>
              <button
                onClick={() => setActiveTab('fees')}
                className={`flex-1 py-2 text-center text-[10px] font-bold rounded-md ${activeTab === 'fees' ? 'bg-white text-indigo-600 shadow-sm font-extrabold' : 'text-slate-500'}`}
              >
                FEES
              </button>
            </div>

            {/* Action Alerts */}
            {actionError && (
              <div className="bg-rose-50 border border-rose-200 p-4 rounded-lg flex items-center gap-2 text-rose-700">
                <span className="text-xs font-bold">{actionError}</span>
              </div>
            )}

            {/* TAB: STUDENTS */}
            {activeTab === 'students' && (
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
              {/* Form to Register Student */}
              <div className="lg:col-span-1 bg-white border border-slate-100 shadow-sm rounded-3xl p-6 h-fit space-y-6">
                <div>
                  <h3 className="text-lg font-bold text-slate-900">Add New Student</h3>
                  <p className="text-xs text-slate-500 font-semibold mt-1">Issue unique system access credentials for a student.</p>
                </div>

                <form onSubmit={handleRegisterStudent} className="space-y-4">
                  <div>
                    <label className="block text-xs font-bold text-slate-600 uppercase tracking-wider mb-1">Student Name</label>
                    <input
                      type="text"
                      required
                      placeholder="Jonathan Smith"
                      value={stuName}
                      onChange={(e) => setStuName(e.target.value)}
                      className="block w-full px-4 py-3 border border-slate-200 rounded-xl focus:ring-2 focus:ring-indigo-500 focus:outline-none text-sm text-slate-900 font-semibold"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-slate-600 uppercase tracking-wider mb-1">Student ID (Alphanumeric)</label>
                    <input
                      type="text"
                      required
                      placeholder="e.g. STU101"
                      value={stuId}
                      onChange={(e) => setStuId(e.target.value)}
                      className="block w-full px-4 py-3 border border-slate-200 rounded-xl focus:ring-2 focus:ring-indigo-500 focus:outline-none text-sm text-slate-900 font-semibold uppercase"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-slate-600 uppercase tracking-wider mb-1">Access Passcode (6 digits/letters)</label>
                    <input
                      type="text"
                      required
                      placeholder="e.g. 123456"
                      value={stuPass}
                      onChange={(e) => setStuPass(e.target.value)}
                      className="block w-full px-4 py-3 border border-slate-200 rounded-xl focus:ring-2 focus:ring-indigo-500 focus:outline-none text-sm text-slate-900 font-semibold"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-slate-600 uppercase tracking-wider mb-1">Course / Class Name</label>
                    <input
                      type="text"
                      required
                      placeholder="e.g. Grade 10 - Physics"
                      value={stuClass}
                      onChange={(e) => setStuClass(e.target.value)}
                      className="block w-full px-4 py-3 border border-slate-200 rounded-xl focus:ring-2 focus:ring-indigo-500 focus:outline-none text-sm text-slate-900 font-semibold"
                    />
                  </div>

                  <button
                    type="submit"
                    disabled={submitting}
                    className="w-full py-3 px-4 bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-sm rounded-xl transition-colors flex justify-center items-center space-x-2"
                  >
                    <UserPlus className="h-4 w-4" />
                    <span>Register Student</span>
                  </button>
                </form>
              </div>

              {/* Students Table / List */}
              <div className="lg:col-span-2 bg-white border border-slate-100 shadow-sm rounded-3xl overflow-hidden p-6">
                <div className="mb-6">
                  <h3 className="text-lg font-bold text-slate-900">Student Roster</h3>
                  <p className="text-xs text-slate-500 font-semibold">Distribute these Custom IDs and Passcodes to your students so they can access their portals.</p>
                </div>

                {students.length === 0 ? (
                  <div className="text-center py-12">
                    <Users className="h-12 w-12 text-slate-300 mx-auto mb-4" />
                    <p className="text-slate-500 font-semibold">No students registered yet. Create one on the left!</p>
                  </div>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="min-w-full divide-y divide-slate-150">
                      <thead>
                        <tr className="bg-slate-50">
                          <th className="px-6 py-3.5 text-left text-xs font-bold text-slate-500 uppercase tracking-wider rounded-l-xl">Name</th>
                          <th className="px-6 py-3.5 text-left text-xs font-bold text-slate-500 uppercase tracking-wider">Student ID</th>
                          <th className="px-6 py-3.5 text-left text-xs font-bold text-slate-500 uppercase tracking-wider">Passcode</th>
                          <th className="px-6 py-3.5 text-left text-xs font-bold text-slate-500 uppercase tracking-wider">Class</th>
                          <th className="px-6 py-3.5 text-left text-xs font-bold text-slate-500 uppercase tracking-wider">Syllabus Progress</th>
                          <th className="px-6 py-3.5 text-right text-xs font-bold text-slate-500 uppercase tracking-wider rounded-r-xl">Actions</th>
                        </tr>
                      </thead>
                      <tbody className="bg-white divide-y divide-slate-100">
                        {students.map((student) => {
                          const rate = getStudentCompletionRate(student.studentId);
                          return (
                            <tr key={student.studentId} className="hover:bg-slate-50/50">
                              <td className="px-6 py-4 whitespace-nowrap text-sm font-bold text-slate-900">{student.name}</td>
                              <td className="px-6 py-4 whitespace-nowrap text-sm font-extrabold text-indigo-600">{student.studentId}</td>
                              <td className="px-6 py-4 whitespace-nowrap text-sm font-mono font-bold text-slate-600">{student.passcode}</td>
                              <td className="px-6 py-4 whitespace-nowrap text-sm font-semibold text-slate-500">{student.className}</td>
                              <td className="px-6 py-4 whitespace-nowrap text-sm">
                                <div className="flex items-center space-x-2">
                                  <div className="w-24 bg-slate-100 h-2 rounded-full overflow-hidden">
                                    <div className="bg-emerald-500 h-full rounded-full" style={{ width: `${rate}%` }} />
                                  </div>
                                  <span className="text-xs font-bold text-slate-700">{rate}%</span>
                                </div>
                              </td>
                              <td className="px-6 py-4 whitespace-nowrap text-right text-sm">
                                <button
                                  onClick={() => handleDeleteStudent(student.studentId)}
                                  className="text-rose-500 hover:text-rose-700 p-2 hover:bg-rose-50 rounded-lg transition-colors"
                                >
                                  <Trash2 className="h-4 w-4" />
                                </button>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* TAB: SYLLABUS */}
          {activeTab === 'syllabus' && (
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
              {/* Form to Add Syllabus Item */}
              <div className="lg:col-span-1 bg-white border border-slate-100 shadow-sm rounded-3xl p-6 h-fit space-y-6">
                <div>
                  <h3 className="text-lg font-bold text-slate-900">Define Course Topic</h3>
                  <p className="text-xs text-slate-500 font-semibold mt-1">Insert a new chapter, sub-topic, or module into the class syllabus.</p>
                </div>

                <form onSubmit={handleAddSyllabus} className="space-y-4">
                  <div>
                    <label className="block text-xs font-bold text-slate-600 uppercase tracking-wider mb-1">Subject</label>
                    <input
                      type="text"
                      required
                      placeholder="e.g. Mathematics, Science"
                      value={sylSubject}
                      onChange={(e) => setSylSubject(e.target.value)}
                      className="block w-full px-4 py-3 border border-slate-200 rounded-xl focus:ring-2 focus:ring-indigo-500 focus:outline-none text-sm text-slate-900 font-semibold"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-slate-600 uppercase tracking-wider mb-1">Topic Title</label>
                    <input
                      type="text"
                      required
                      placeholder="e.g. Chapter 1: Limits and Derivatives"
                      value={sylTitle}
                      onChange={(e) => setSylTitle(e.target.value)}
                      className="block w-full px-4 py-3 border border-slate-200 rounded-xl focus:ring-2 focus:ring-indigo-500 focus:outline-none text-sm text-slate-900 font-semibold"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-slate-600 uppercase tracking-wider mb-1">Description / Core Concepts</label>
                    <textarea
                      required
                      rows={4}
                      placeholder="Discuss basic theorems, formulate mathematical induction, and solve practical limits problems."
                      value={sylDesc}
                      onChange={(e) => setSylDesc(e.target.value)}
                      className="block w-full px-4 py-3 border border-slate-200 rounded-xl focus:ring-2 focus:ring-indigo-500 focus:outline-none text-sm text-slate-900 font-semibold"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-slate-600 uppercase tracking-wider mb-1">References & Resources (Optional)</label>
                    <textarea
                      rows={2}
                      placeholder="e.g. Textbook pages 140-155, or Khan Academy Limits link"
                      value={sylRes}
                      onChange={(e) => setSylRes(e.target.value)}
                      className="block w-full px-4 py-3 border border-slate-200 rounded-xl focus:ring-2 focus:ring-indigo-500 focus:outline-none text-sm text-slate-900 font-semibold"
                    />
                  </div>

                  <button
                    type="submit"
                    disabled={submitting}
                    className="w-full py-3 px-4 bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-sm rounded-xl transition-colors flex justify-center items-center space-x-2"
                  >
                    <Plus className="h-4 w-4" />
                    <span>Create Syllabus Topic</span>
                  </button>
                </form>
              </div>

              {/* Syllabus List */}
              <div className="lg:col-span-2 bg-white border border-slate-100 shadow-sm rounded-3xl p-6">
                <div className="mb-6">
                  <h3 className="text-lg font-bold text-slate-900">Current Course Syllabus</h3>
                  <p className="text-xs text-slate-500 font-semibold">A structural outline of materials assigned. Students see these items instantly in their dashboards.</p>
                </div>

                {syllabus.length === 0 ? (
                  <div className="text-center py-12">
                    <BookOpen className="h-12 w-12 text-slate-300 mx-auto mb-4" />
                    <p className="text-slate-500 font-semibold">No syllabus topics added yet. Add your first topic on the left!</p>
                  </div>
                ) : (
                  <div className="space-y-4">
                    {syllabus.map((item) => (
                      <div key={item.id} className="p-5 border border-slate-100 rounded-2xl bg-slate-50/50 flex items-start justify-between space-x-4">
                        <div className="flex-1 min-w-0">
                          <span className="px-2 py-0.5 rounded-md text-[10px] font-bold bg-indigo-50 text-indigo-600 uppercase tracking-wider">
                            {item.subject}
                          </span>
                          <h4 className="text-base font-bold text-slate-900 mt-2">{item.title}</h4>
                          <p className="text-slate-600 text-sm mt-1 whitespace-pre-wrap">{item.description}</p>
                          {item.resources && (
                            <div className="mt-3 text-xs text-slate-500 font-bold bg-white border border-slate-100 rounded-xl p-3 flex items-start space-x-2">
                              <BookOpen className="h-4 w-4 text-indigo-500 flex-shrink-0 mt-0.5" />
                              <span>{item.resources}</span>
                            </div>
                          )}
                        </div>

                        <button
                          onClick={() => handleDeleteSyllabus(item.id)}
                          className="text-rose-500 hover:text-rose-700 p-2 hover:bg-rose-50 rounded-lg transition-colors self-start"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* TAB: GRADES & PERFORMANCE */}
          {activeTab === 'grades' && (
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
              {/* Left Column: Student Selector */}
              <div className="lg:col-span-1 bg-white border border-slate-100 shadow-sm rounded-3xl p-6 h-fit space-y-4">
                <div>
                  <h3 className="text-lg font-bold text-slate-900">Select Student</h3>
                  <p className="text-xs text-slate-500 font-semibold mt-1">Review completeness and input evaluation scores.</p>
                </div>

                {students.length === 0 ? (
                  <p className="text-xs text-slate-400 text-center font-bold">Please add students first.</p>
                ) : (
                  <div className="space-y-2">
                    {students.map((student) => {
                      const isSelected = selectedStudent?.studentId === student.studentId;
                      const rate = getStudentCompletionRate(student.studentId);
                      return (
                        <div
                          key={student.studentId}
                          onClick={() => handleSelectStudent(student)}
                          className={`p-4 rounded-2xl cursor-pointer border transition-all flex items-center justify-between ${
                            isSelected 
                              ? 'border-indigo-600 bg-indigo-50/50' 
                              : 'border-slate-100 hover:border-slate-200 hover:bg-slate-50/30'
                          }`}
                        >
                          <div>
                            <div className="text-sm font-bold text-slate-900">{student.name}</div>
                            <div className="text-xs text-slate-500 font-semibold">{student.studentId} • {student.className}</div>
                          </div>
                          <span className={`text-xs font-black px-2.5 py-1 rounded-full ${
                            rate === 100 
                              ? 'bg-emerald-100 text-emerald-800' 
                              : 'bg-indigo-100 text-indigo-800'
                          }`}>
                            {rate}% Complete
                          </span>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* Right Column: Topics List with Grade inputs */}
              <div className="lg:col-span-2 bg-white border border-slate-100 shadow-sm rounded-3xl p-6">
                {selectedStudent ? (
                  <div className="space-y-6">
                    <div className="border-b border-slate-150 pb-4 flex justify-between items-center">
                      <div>
                        <h3 className="text-xl font-black text-slate-900">{selectedStudent.name}'s Progress Overview</h3>
                        <p className="text-xs text-indigo-600 font-bold mt-1">Student ID: {selectedStudent.studentId} • {selectedStudent.className}</p>
                      </div>
                      <span className="text-3xl font-black text-indigo-600 bg-indigo-50 px-4 py-2 rounded-2xl">
                        {getStudentCompletionRate(selectedStudent.studentId)}%
                      </span>
                    </div>

                    {syllabus.length === 0 ? (
                      <div className="text-center py-12 text-slate-400 font-bold">
                        Please configure syllabus modules under the Syllabus tab.
                      </div>
                    ) : (
                      <div className="space-y-6">
                        {syllabus.map((item) => {
                          const prog = progress.find(p => p.studentId === selectedStudent.studentId && p.syllabusId === item.id);
                          const status = prog ? prog.status : 'not_started';

                          return (
                            <div key={item.id} className="p-5 border border-slate-100 rounded-2xl bg-slate-50/30 space-y-4">
                              <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between space-y-2 sm:space-y-0">
                                <div>
                                  <span className="px-2.5 py-0.5 rounded-md text-[10px] font-bold bg-slate-100 text-slate-600 uppercase">
                                    {item.subject}
                                  </span>
                                  <h4 className="text-base font-bold text-slate-900 mt-1">{item.title}</h4>
                                </div>
                                <div className="flex items-center space-x-2">
                                  {status === 'completed' && (
                                    <span className="inline-flex items-center px-2 py-1 rounded-lg text-xs font-bold bg-emerald-50 text-emerald-700 border border-emerald-100">
                                      <CheckCircle2 className="mr-1 h-3.5 w-3.5" /> Completed
                                    </span>
                                  )}
                                  {status === 'in_progress' && (
                                    <span className="inline-flex items-center px-2 py-1 rounded-lg text-xs font-bold bg-amber-50 text-amber-700 border border-amber-100">
                                      <Clock className="mr-1 h-3.5 w-3.5" /> In Progress
                                    </span>
                                  )}
                                  {status === 'not_started' && (
                                    <span className="inline-flex items-center px-2 py-1 rounded-lg text-xs font-bold bg-slate-100 text-slate-600 border border-slate-200">
                                      <AlertCircle className="mr-1 h-3.5 w-3.5" /> Not Started
                                    </span>
                                  )}
                                </div>
                              </div>

                              {/* Grade and Feedback Form */}
                              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-3 border-t border-slate-100">
                                <div>
                                  <label className="block text-xs font-bold text-slate-500 uppercase tracking-wider mb-1">Score / Grade Awarded</label>
                                  <input
                                    type="text"
                                    placeholder="e.g. A+, 95/100, Satisfactory"
                                    value={gradeInput[item.id] || ''}
                                    onChange={(e) => setGradeInput(prev => ({ ...prev, [item.id]: e.target.value }))}
                                    className="block w-full px-3 py-2 border border-slate-200 rounded-xl focus:ring-2 focus:ring-indigo-500 focus:outline-none text-xs text-slate-900 font-semibold"
                                  />
                                </div>
                                <div>
                                  <label className="block text-xs font-bold text-slate-500 uppercase tracking-wider mb-1">Instructor Remarks & Feedback</label>
                                  <input
                                    type="text"
                                    placeholder="Exceptional proof construction and mathematical rigor."
                                    value={feedbackInput[item.id] || ''}
                                    onChange={(e) => setFeedbackInput(prev => ({ ...prev, [item.id]: e.target.value }))}
                                    className="block w-full px-3 py-2 border border-slate-200 rounded-xl focus:ring-2 focus:ring-indigo-500 focus:outline-none text-xs text-slate-900 font-semibold"
                                  />
                                </div>
                              </div>

                              <div className="flex justify-end pt-2">
                                <button
                                  onClick={() => handleAssignGrade(selectedStudent.studentId, item.id)}
                                  className="px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-xs rounded-xl transition-all shadow-sm flex items-center space-x-1.5"
                                >
                                  <ClipboardCheck className="h-3.5 w-3.5" />
                                  <span>Update Evaluation</span>
                                </button>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                ) : (
                  <div className="text-center py-20 text-slate-400">
                    <Award className="h-12 w-12 text-slate-300 mx-auto mb-4" />
                    <p className="font-bold">Select a student from the sidebar roster to review and score their work.</p>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* TAB: ID CARD GENERATOR */}
          {activeTab === 'idcards' && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
              {/* Left Column: Student Selector (4 cols) */}
              <div className="lg:col-span-4 bg-white border border-slate-100 shadow-sm rounded-3xl p-6 h-fit space-y-4">
                <div>
                  <h3 className="text-lg font-bold text-slate-900">Select Student</h3>
                  <p className="text-xs text-slate-500 font-semibold mt-1">Select a student from the roster to generate their ID card.</p>
                </div>

                {students.length === 0 ? (
                  <p className="text-xs text-slate-400 text-center font-bold py-6">Please add students first.</p>
                ) : (
                  <div className="space-y-2 max-h-[450px] overflow-y-auto pr-1">
                    {students.map((student) => {
                      const isSelected = selectedCardStudent?.studentId === student.studentId;
                      return (
                        <div
                          key={student.studentId}
                          onClick={() => setSelectedCardStudent(student)}
                          className={`p-4 rounded-2xl cursor-pointer border transition-all flex items-center justify-between group/item ${
                            isSelected 
                              ? 'border-indigo-600 bg-indigo-50/50' 
                              : 'border-slate-100 hover:border-slate-200 hover:bg-slate-50/30'
                          }`}
                        >
                          <div className="flex items-center gap-3">
                            {student.photo ? (
                              <img 
                                src={student.photo} 
                                alt={student.name} 
                                className="w-10 h-10 rounded-xl object-cover border border-slate-200" 
                              />
                            ) : (
                              <div className="w-10 h-10 rounded-xl bg-slate-100 flex items-center justify-center text-slate-400 border border-slate-200">
                                <User className="h-5 w-5" />
                              </div>
                            )}
                            <div>
                              <div className="text-sm font-bold text-slate-900">{student.name}</div>
                              <div className="text-xs text-slate-500 font-semibold">{student.studentId} • {student.className}</div>
                            </div>
                          </div>
                          <div className="flex items-center gap-1.5" onClick={e => e.stopPropagation()}>
                            <button
                              onClick={() => {
                                handleDeleteStudent(student.studentId);
                                if (selectedCardStudent?.studentId === student.studentId) {
                                  setSelectedCardStudent(null);
                                }
                              }}
                              className="text-rose-500 hover:text-rose-700 p-1.5 hover:bg-rose-50 rounded-lg transition-colors md:opacity-0 group-hover/item:opacity-100 focus:opacity-100"
                              title="Delete Student"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                            <ChevronRight className={`h-4 w-4 text-slate-400 transition-transform ${isSelected ? 'rotate-90 text-indigo-600' : ''}`} />
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* Right Column: ID Card Preview & Customize Controls (8 cols) */}
              <div className="lg:col-span-8 grid grid-cols-1 md:grid-cols-12 gap-8">
                {selectedCardStudent ? (
                  <>
                    {/* ID Card Display Area (7 cols on medium+) */}
                    <div className="md:col-span-7 flex justify-center">
                      <div 
                        id={`id-card-${selectedCardStudent.studentId}`}
                        className="w-[320px] h-[480px] bg-white rounded-3xl shadow-xl border border-slate-200 overflow-hidden flex flex-col relative"
                        style={{ contentVisibility: 'auto' }}
                      >
                        {/* Dynamic Header Gradient based on Theme */}
                        <div className={`h-36 bg-gradient-to-br flex flex-col justify-between p-5 text-white ${
                          cardTheme === 'indigo' ? 'from-indigo-600 to-violet-800' :
                          cardTheme === 'emerald' ? 'from-emerald-600 to-teal-800' :
                          cardTheme === 'rose' ? 'from-rose-600 to-pink-800' :
                          cardTheme === 'slate' ? 'from-slate-700 to-slate-900' :
                          'from-amber-500 to-orange-700'
                        }`}>
                          <div className="flex items-center justify-between">
                            <div className="flex items-center gap-1.5">
                              <img src="/assets/logo.png" className="w-5 h-5 rounded object-contain bg-white p-0.5" alt="THIK CODEACADMEY Logo" />
                              <span className="text-[9px] font-black tracking-widest uppercase opacity-90">THIK CODEACADMEY</span>
                            </div>
                            <span className="text-[8px] font-bold px-2 py-0.5 bg-white/25 rounded-full uppercase tracking-wider">Official ID</span>
                          </div>
                          <div className="pb-2">
                            <h2 className="text-xs font-black tracking-wider uppercase leading-tight">THIK CODEACADMEY</h2>
                            <p className="text-[7px] tracking-widest font-semibold opacity-75">STUDENT ACCESS IDENTIFICATION</p>
                          </div>
                        </div>

                        {/* Student Details and Photo block */}
                        <div className="flex-1 flex flex-col items-center justify-center px-6 pb-6 pt-16 relative">
                          {/* Photo Badge overlaying the header */}
                          <div className="absolute -top-14 w-28 h-28 rounded-2xl overflow-hidden border-4 border-white shadow-lg bg-slate-50 flex items-center justify-center group">
                            {selectedCardStudent.photo ? (
                              <img 
                                src={selectedCardStudent.photo} 
                                alt={selectedCardStudent.name} 
                                className="w-full h-full object-cover" 
                              />
                            ) : (
                              <div className="w-full h-full bg-slate-100 flex flex-col items-center justify-center text-slate-400">
                                <User className="h-10 w-10 text-slate-300" />
                                <span className="text-[9px] font-bold text-slate-400 mt-1">NO PHOTO</span>
                              </div>
                            )}
                          </div>

                          {/* Student Identifiers */}
                          <div className="text-center w-full space-y-1.5 mb-5 mt-2">
                            <h3 className="text-lg font-black text-slate-900 leading-tight tracking-tight uppercase">
                              {selectedCardStudent.name}
                            </h3>
                            <div className="inline-flex px-3 py-0.5 rounded-full text-[10px] font-bold bg-slate-100 text-slate-600 border border-slate-200/50">
                              {selectedCardStudent.className}
                            </div>
                            <div className="grid grid-cols-2 gap-3 pt-3 border-t border-slate-100 text-left">
                              <div>
                                <span className="text-[8px] font-bold text-slate-400 uppercase tracking-widest block">Login ID</span>
                                <span className="text-xs font-mono font-black text-slate-800">{selectedCardStudent.studentId}</span>
                              </div>
                              <div>
                                <span className="text-[8px] font-bold text-slate-400 uppercase tracking-widest block">Passcode</span>
                                <span className="text-xs font-mono font-black text-slate-800">{selectedCardStudent.passcode}</span>
                              </div>
                            </div>
                          </div>

                          {/* Barcode Widget */}
                          <div className="w-full mt-auto">
                            <Barcode value={selectedCardStudent.studentId} />
                          </div>
                        </div>

                        {/* Card bottom bar */}
                        <div className={`h-3 bg-gradient-to-r ${
                          cardTheme === 'indigo' ? 'from-indigo-600 to-violet-800' :
                          cardTheme === 'emerald' ? 'from-emerald-600 to-teal-800' :
                          cardTheme === 'rose' ? 'from-rose-600 to-pink-800' :
                          cardTheme === 'slate' ? 'from-slate-700 to-slate-900' :
                          'from-amber-500 to-orange-700'
                        }`}></div>
                      </div>
                    </div>

                    {/* ID Card Customization & Actions panel (5 cols on medium+) */}
                    <div className="md:col-span-5 bg-white border border-slate-100 shadow-sm rounded-3xl p-6 space-y-6">
                      <div>
                        <h4 className="text-sm font-bold text-slate-900">Card Controls</h4>
                        <p className="text-xs text-slate-500 mt-0.5">Customize theme, add photos, and print/export cards.</p>
                      </div>

                      {/* Theme selection */}
                      <div className="space-y-2">
                        <label className="block text-[10px] font-bold text-slate-500 uppercase tracking-wider">Choose Card Theme</label>
                        <div className="flex flex-wrap gap-2.5">
                          {(['indigo', 'emerald', 'rose', 'slate', 'amber'] as const).map((t) => (
                            <button
                              key={t}
                              onClick={() => setCardTheme(t)}
                              className={`w-7 h-7 rounded-full border-2 transition-all shadow-sm ${
                                cardTheme === t ? 'border-slate-800 scale-110 shadow-md' : 'border-transparent hover:scale-105'
                              } ${
                                t === 'indigo' ? 'bg-indigo-600' :
                                t === 'emerald' ? 'bg-emerald-600' :
                                t === 'rose' ? 'bg-rose-600' :
                                t === 'slate' ? 'bg-slate-700' :
                                'bg-amber-500'
                              }`}
                              title={`${t.charAt(0).toUpperCase() + t.slice(1)} Theme`}
                            />
                          ))}
                        </div>
                      </div>

                      {/* Photo upload input */}
                      <div className="space-y-2 pt-2 border-t border-slate-100">
                        <label className="block text-[10px] font-bold text-slate-500 uppercase tracking-wider">Student Photo</label>
                        <div className="flex flex-col sm:flex-row gap-3">
                          <label className="flex-1 py-2.5 px-4 bg-slate-50 hover:bg-slate-100 border border-slate-200 text-slate-700 text-xs font-bold rounded-xl shadow-sm transition-all flex items-center justify-center gap-2 cursor-pointer">
                            <Upload className="h-4 w-4 text-slate-500" />
                            <span>{selectedCardStudent.photo ? 'Change Photo' : 'Upload Image'}</span>
                            <input 
                              type="file" 
                              accept="image/*" 
                              onChange={(e) => handlePhotoUpload(e, selectedCardStudent.studentId)}
                              className="hidden" 
                            />
                          </label>
                          {selectedCardStudent.photo && (
                            <button
                              onClick={() => handleRemovePhoto(selectedCardStudent.studentId)}
                              className="py-2.5 px-4 bg-rose-50 hover:bg-rose-100 border border-rose-200 text-rose-700 text-xs font-bold rounded-xl shadow-sm transition-all flex items-center justify-center gap-2"
                              title="Delete Student Photo"
                            >
                              <Trash2 className="h-4 w-4" />
                              <span>Remove Photo</span>
                            </button>
                          )}
                        </div>
                        <p className="text-[9px] text-slate-400 leading-normal font-semibold">Select a clear, profile photo (under 2MB, formats: JPG, PNG, WEBP).</p>
                      </div>

                      {/* Actions */}
                      <div className="space-y-3 pt-4 border-t border-slate-100">
                        <button
                          onClick={() => handlePrintCard(selectedCardStudent)}
                          className="w-full py-3 px-4 bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-sm rounded-xl transition-all shadow-sm flex items-center justify-center gap-2"
                        >
                          <Printer className="h-4 w-4" />
                          <span>Print ID Card</span>
                        </button>
                      </div>
                    </div>
                  </>
                ) : (
                  <div className="col-span-12 bg-slate-50/50 border border-dashed border-slate-200 rounded-3xl p-12 text-center text-slate-400">
                    <CreditCard className="h-16 w-16 text-slate-300 mx-auto mb-4" />
                    <h4 className="font-bold text-base text-slate-700">No Student Selected</h4>
                    <p className="text-xs text-slate-500 max-w-xs mx-auto mt-2">Select a student from the Roster list on the left to preview, configure, and generate their official access ID card.</p>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* TAB: FEE MANAGEMENT */}
          {activeTab === 'fees' && (
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
              {/* Form to Assign Fee */}
              <div className="lg:col-span-1 bg-white border border-slate-100 shadow-sm rounded-3xl p-6 h-fit space-y-6">
                <div>
                  <h3 className="text-lg font-bold text-slate-900">Assign Student Fee</h3>
                  <p className="text-xs text-slate-500 font-semibold mt-1">Upload a fee payment requirement for a student.</p>
                </div>

                <form onSubmit={handleAssignFee} className="space-y-4">
                  <div>
                    <label className="block text-xs font-bold text-slate-600 uppercase tracking-wider mb-1">Target Student</label>
                    <select
                      required
                      value={feeStudentId}
                      onChange={(e) => setFeeStudentId(e.target.value)}
                      className="block w-full px-4 py-3 border border-slate-200 rounded-xl focus:ring-2 focus:ring-indigo-500 focus:outline-none text-sm text-slate-900 font-semibold bg-white"
                    >
                      <option value="">-- Choose Student --</option>
                      {students.map((student) => (
                        <option key={student.studentId} value={student.studentId}>
                          {student.name} ({student.studentId})
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-slate-600 uppercase tracking-wider mb-1">Fee Amount (INR)</label>
                    <input
                      type="number"
                      required
                      min="0"
                      step="0.01"
                      placeholder="e.g. 150.00"
                      value={feeAmount}
                      onChange={(e) => setFeeAmount(e.target.value)}
                      className="block w-full px-4 py-3 border border-slate-200 rounded-xl focus:ring-2 focus:ring-indigo-500 focus:outline-none text-sm text-slate-900 font-semibold"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-slate-600 uppercase tracking-wider mb-1">Description</label>
                    <input
                      type="text"
                      required
                      placeholder="e.g. Term 2 Tuition, Computer Lab Fee"
                      value={feeDescription}
                      onChange={(e) => setFeeDescription(e.target.value)}
                      className="block w-full px-4 py-3 border border-slate-200 rounded-xl focus:ring-2 focus:ring-indigo-500 focus:outline-none text-sm text-slate-900 font-semibold"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-slate-600 uppercase tracking-wider mb-1">Due Date</label>
                    <input
                      type="date"
                      required
                      value={feeDueDate}
                      onChange={(e) => setFeeDueDate(e.target.value)}
                      className="block w-full px-4 py-3 border border-slate-200 rounded-xl focus:ring-2 focus:ring-indigo-500 focus:outline-none text-sm text-slate-900 font-semibold"
                    />
                  </div>

                  <button
                    type="submit"
                    disabled={submitting}
                    className="w-full py-3 px-4 bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-sm rounded-xl transition-all shadow-sm flex items-center justify-center space-x-2"
                  >
                    <Plus className="h-4 w-4" />
                    <span>{submitting ? 'Assigning...' : 'Assign Student Fee'}</span>
                  </button>
                </form>
              </div>

              {/* Fees List */}
              <div className="lg:col-span-2 bg-white border border-slate-100 shadow-sm rounded-3xl p-6">
                <div>
                  <h3 className="text-lg font-bold text-slate-900">Student Fees Ledger</h3>
                  <p className="text-xs text-slate-500 font-semibold mt-1">Ledger tracking assigned and collected student fees.</p>
                </div>

                {fees.length === 0 ? (
                  <div className="text-center py-16 text-slate-400 font-bold border border-dashed border-slate-200 rounded-3xl mt-6">
                    No fees have been assigned yet.
                  </div>
                ) : (
                  <div className="overflow-x-auto mt-6 border border-slate-100 rounded-2xl">
                    <table className="min-w-full divide-y divide-slate-100">
                      <thead className="bg-slate-50/50">
                        <tr>
                          <th className="px-6 py-3.5 text-left text-[10px] font-bold text-slate-400 uppercase tracking-wider">Student</th>
                          <th className="px-6 py-3.5 text-left text-[10px] font-bold text-slate-400 uppercase tracking-wider">Description</th>
                          <th className="px-6 py-3.5 text-left text-[10px] font-bold text-slate-400 uppercase tracking-wider">Amount</th>
                          <th className="px-6 py-3.5 text-left text-[10px] font-bold text-slate-400 uppercase tracking-wider">Due Date</th>
                          <th className="px-6 py-3.5 text-left text-[10px] font-bold text-slate-400 uppercase tracking-wider">Status</th>
                          <th className="px-6 py-3.5 text-left text-[10px] font-bold text-slate-400 uppercase tracking-wider">Payment Details</th>
                          <th className="px-6 py-3.5 text-right text-[10px] font-bold text-slate-400 tracking-wider" />
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 bg-white">
                        {fees.map((fee) => {
                          const student = students.find(s => s.studentId === fee.studentId);
                          const isUPI = fee.transactionId?.startsWith('UPI-');
                          return (
                            <tr key={fee.id} className="hover:bg-slate-50/50">
                              <td className="px-6 py-4 whitespace-nowrap text-sm">
                                <div className="font-bold text-slate-900">{student ? student.name : 'Unknown'}</div>
                                <div className="text-xs font-extrabold text-indigo-600">{fee.studentId}</div>
                              </td>
                              <td className="px-6 py-4 text-sm font-semibold text-slate-600 max-w-[180px] truncate" title={fee.description}>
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
                              <td className="px-6 py-4 text-xs max-w-[220px]">
                                {fee.status === 'paid' ? (
                                  <div className="space-y-1.5">
                                    {/* Payment Method Badge */}
                                    <div className="flex items-center gap-1.5">
                                      <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-black border ${
                                        isUPI
                                          ? 'bg-indigo-50 border-indigo-200 text-indigo-700'
                                          : 'bg-slate-100 border-slate-200 text-slate-700'
                                      }`}>
                                        {isUPI ? '📱 UPI' : '💳 Card'}
                                      </span>
                                    </div>
                                    {/* Transaction ID */}
                                    <div className="font-bold text-slate-700 font-mono text-[11px] truncate" title={fee.transactionId}>
                                      {fee.transactionId}
                                    </div>
                                    {/* Paid At */}
                                    <div className="text-[10px] text-slate-400">
                                      {new Date(fee.paidAt || '').toLocaleString(undefined, {
                                        dateStyle: 'medium',
                                        timeStyle: 'short'
                                      })}
                                    </div>
                                  </div>
                                ) : (
                                  <span className="text-slate-400 italic">Awaiting Payment</span>
                                )}
                              </td>
                              <td className="px-6 py-4 whitespace-nowrap text-right text-sm">
                                <button
                                  onClick={() => handleDeleteFee(fee.id)}
                                  className="text-rose-500 hover:text-rose-700 p-2 hover:bg-rose-50 rounded-lg transition-colors"
                                >
                                  <Trash2 className="h-4 w-4" />
                                </button>
                              </td>
                            </tr>
                          );
                        })}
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
    </div>
  );
}
