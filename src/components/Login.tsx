/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState } from 'react';
import { BookOpen, User, GraduationCap, Lock, Mail, ArrowRight, CheckCircle2 } from 'lucide-react';
import { motion } from 'motion/react';
import { apiFetch } from '../lib/api';

interface LoginProps {
  onLoginSuccess: (token: string, user: any) => void;
}

export default function Login({ onLoginSuccess }: LoginProps) {
  const [activeTab, setActiveTab] = useState<'student' | 'teacher'>('student');
  const [isRegistering, setIsRegistering] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  // Form Fields
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [studentId, setStudentId] = useState('');
  const [passcode, setPasscode] = useState('');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);

    try {
      let endpoint = '';
      let body = {};

      if (activeTab === 'student') {
        endpoint = '/api/auth/student/login';
        body = { studentId: studentId.toUpperCase().trim(), passcode: passcode.trim() };
      } else {
        endpoint = isRegistering ? '/api/auth/teacher/register' : '/api/auth/teacher/login';
        body = isRegistering 
          ? { name: name.trim(), email: email.toLowerCase().trim(), password }
          : { email: email.toLowerCase().trim(), password };
      }

      const res = await apiFetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body)
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Authentication failed');
      }

      onLoginSuccess(data.token, data.user);
    } catch (err: any) {
      setError(err.message || 'Something went wrong');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col justify-center py-12 px-4 sm:px-6 lg:px-8 font-sans">
      <motion.div 
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.5 }}
        className="sm:mx-auto sm:w-full sm:max-w-md"
      >
        <div className="flex justify-center items-center gap-3">
          <img src="/assets/logo.png" className="w-12 h-12 rounded-xl object-contain shadow-md bg-white p-0.5" alt="THIK CODEACADMEY Logo" />
          <div className="flex flex-col items-start">
            <span className="text-2xl font-black tracking-tight text-slate-900 leading-none">THIK</span>
            <span className="text-xs font-bold text-indigo-600 tracking-widest uppercase leading-none mt-1">CODEACADMEY</span>
          </div>
        </div>
        <h2 className="mt-6 text-center text-3xl font-extrabold text-slate-900 tracking-tight">
          {activeTab === 'student' ? 'Student Portal' : 'Teacher Portal'}
        </h2>
        <p className="mt-2 text-center text-xs font-medium text-slate-500 uppercase tracking-wider">
          Term 2: Advanced Academic Management
        </p>
      </motion.div>

      <motion.div 
        initial={{ opacity: 0, scale: 0.95 }}
        animate={{ opacity: 1, scale: 1 }}
        transition={{ duration: 0.5, delay: 0.1 }}
        className="mt-8 sm:mx-auto sm:w-full sm:max-w-md"
      >
        <div className="bg-white py-8 px-4 shadow-sm rounded-xl sm:px-10 border border-slate-200">
          {/* Tabs */}
          <div className="flex bg-slate-100 p-1 rounded-lg mb-8 border border-slate-200/50">
            <button
              onClick={() => {
                setActiveTab('student');
                setIsRegistering(false);
                setError(null);
              }}
              className={`flex-1 py-2.5 text-xs font-bold rounded-md flex items-center justify-center space-x-2 transition-all ${
                activeTab === 'student'
                  ? 'bg-white text-indigo-600 shadow-sm border border-slate-200/30 font-extrabold'
                  : 'text-slate-500 hover:text-slate-900'
              }`}
              id="tab-student"
            >
              <GraduationCap className="h-4 w-4" />
              <span>STUDENT PORTAL</span>
            </button>
            <button
              onClick={() => {
                setActiveTab('teacher');
                setIsRegistering(false);
                setError(null);
              }}
              className={`flex-1 py-2.5 text-xs font-bold rounded-md flex items-center justify-center space-x-2 transition-all ${
                activeTab === 'teacher'
                  ? 'bg-white text-indigo-600 shadow-sm border border-slate-200/30 font-extrabold'
                  : 'text-slate-500 hover:text-slate-900'
              }`}
              id="tab-teacher"
            >
              <User className="h-4 w-4" />
              <span>TEACHER PORTAL</span>
            </button>
          </div>

          <form className="space-y-5" onSubmit={handleSubmit}>
            {error && (
              <div className="bg-rose-50 border border-rose-200 p-4 rounded-lg flex items-start space-x-2">
                <p className="text-xs text-rose-700 font-bold">{error}</p>
              </div>
            )}

            {activeTab === 'student' ? (
              // Student Fields
              <>
                <div>
                  <label htmlFor="student-id" className="block text-[11px] font-bold text-slate-500 uppercase tracking-wider mb-1.5">
                    Student ID
                  </label>
                  <div className="relative rounded-lg shadow-sm">
                    <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-slate-400">
                      <GraduationCap className="h-4 w-4" />
                    </div>
                    <input
                      id="student-id"
                      type="text"
                      required
                      placeholder="e.g. STU101"
                      value={studentId}
                      onChange={(e) => setStudentId(e.target.value)}
                      className="block w-full pl-10 pr-3 py-2.5 bg-slate-50 border border-slate-200 rounded-lg focus:ring-1 focus:ring-indigo-500 focus:border-indigo-500 text-sm text-slate-900 placeholder-slate-400 font-semibold focus:outline-none transition-all"
                    />
                  </div>
                  <p className="mt-1.5 text-[10px] text-slate-400 font-medium">Provide the unique credential issued by your teacher.</p>
                </div>

                <div>
                  <label htmlFor="passcode" className="block text-[11px] font-bold text-slate-500 uppercase tracking-wider mb-1.5">
                    Access Passcode
                  </label>
                  <div className="relative rounded-lg shadow-sm">
                    <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-slate-400">
                      <Lock className="h-4 w-4" />
                    </div>
                    <input
                      id="passcode"
                      type="password"
                      required
                      placeholder="Enter 6-digit passcode"
                      value={passcode}
                      onChange={(e) => setPasscode(e.target.value)}
                      className="block w-full pl-10 pr-3 py-2.5 bg-slate-50 border border-slate-200 rounded-lg focus:ring-1 focus:ring-indigo-500 focus:border-indigo-500 text-sm text-slate-900 placeholder-slate-400 focus:outline-none transition-all"
                    />
                  </div>
                </div>
              </>
            ) : (
              // Teacher Fields
              <>
                {isRegistering && (
                  <div>
                    <label htmlFor="teacher-name" className="block text-[11px] font-bold text-slate-500 uppercase tracking-wider mb-1.5">
                      Full Name
                    </label>
                    <div className="relative rounded-lg shadow-sm">
                      <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-slate-400">
                        <User className="h-4 w-4" />
                      </div>
                      <input
                        id="teacher-name"
                        type="text"
                        required={isRegistering}
                        placeholder="Dr. Sarah Mitchell"
                        value={name}
                        onChange={(e) => setName(e.target.value)}
                        className="block w-full pl-10 pr-3 py-2.5 bg-slate-50 border border-slate-200 rounded-lg focus:ring-1 focus:ring-indigo-500 focus:border-indigo-500 text-sm text-slate-900 placeholder-slate-400 focus:outline-none transition-all"
                      />
                    </div>
                  </div>
                )}

                <div>
                  <label htmlFor="teacher-email" className="block text-[11px] font-bold text-slate-500 uppercase tracking-wider mb-1.5">
                    Email Address
                  </label>
                  <div className="relative rounded-lg shadow-sm">
                    <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-slate-400">
                      <Mail className="h-4 w-4" />
                    </div>
                    <input
                      id="teacher-email"
                      type="email"
                      required
                      placeholder="sarah.mitchell@school.edu"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      className="block w-full pl-10 pr-3 py-2.5 bg-slate-50 border border-slate-200 rounded-lg focus:ring-1 focus:ring-indigo-500 focus:border-indigo-500 text-sm text-slate-900 placeholder-slate-400 focus:outline-none transition-all"
                    />
                  </div>
                </div>

                <div>
                  <label htmlFor="teacher-password" className="block text-[11px] font-bold text-slate-500 uppercase tracking-wider mb-1.5">
                    Password
                  </label>
                  <div className="relative rounded-lg shadow-sm">
                    <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-slate-400">
                      <Lock className="h-4 w-4" />
                    </div>
                    <input
                      id="teacher-password"
                      type="password"
                      required
                      placeholder="••••••••"
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      className="block w-full pl-10 pr-3 py-2.5 bg-slate-50 border border-slate-200 rounded-lg focus:ring-1 focus:ring-indigo-500 focus:border-indigo-500 text-sm text-slate-900 placeholder-slate-400 focus:outline-none transition-all"
                    />
                  </div>
                </div>
              </>
            )}

            <div>
              <button
                type="submit"
                disabled={loading}
                className="w-full flex justify-center items-center py-2.5 px-4 rounded-lg shadow-sm text-xs font-bold text-white bg-indigo-600 hover:bg-indigo-700 focus:outline-none focus:ring-1 focus:ring-indigo-500 transition-colors disabled:opacity-50"
                id="btn-login"
              >
                {loading ? (
                  <span className="flex items-center space-x-2">
                    <svg className="animate-spin h-4 w-4 text-white" fill="none" viewBox="0 0 24 24">
                      <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                      <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
                    </svg>
                    <span>Processing Secure Connection...</span>
                  </span>
                ) : (
                  <span className="flex items-center space-x-2 uppercase tracking-wider">
                    <span>{activeTab === 'student' ? 'Access Student Portal' : (isRegistering ? 'Register & Initialize' : 'Secure Login')}</span>
                    <ArrowRight className="h-3.5 w-3.5" />
                  </span>
                )}
              </button>
            </div>
          </form>

          {activeTab === 'teacher' && (
            <div className="mt-5 text-center">
              <button
                onClick={() => {
                  setIsRegistering(!isRegistering);
                  setError(null);
                }}
                className="text-xs font-bold text-indigo-600 hover:text-indigo-500 focus:outline-none uppercase tracking-wider"
              >
                {isRegistering ? 'Already have an account? Sign In' : 'New Teacher? Create an account'}
              </button>
            </div>
          )}
        </div>
      </motion.div>
    </div>
  );
}
