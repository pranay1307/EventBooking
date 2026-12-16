import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { motion } from 'motion/react';
import {
  User,
  Mail,
  Lock,
  Phone,
  Eye,
  EyeOff,
  AlertCircle,
  CheckCircle,
  ArrowRight
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext.jsx';
import { useCampusConfig } from '../../context/ConfigContext.jsx';

const EMAIL_REGEX = /^[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$/;
const PHONE_REGEX = /^\d{10}$/;
const ROLL_REGEX = /^[A-Z0-9]{6,20}$/;

const validatePasswordPolicy = (pw) => {
  if (!pw || pw.length < 8) return 'Minimum 8 characters required.';
  if (!/[A-Z]/.test(pw)) return 'Must contain at least 1 uppercase letter.';
  if (!/[a-z]/.test(pw)) return 'Must contain at least 1 lowercase letter.';
  if (!/\d/.test(pw)) return 'Must contain at least 1 number.';
  if (!/[!@#$%^&*()_+\-=[\]{};':"\\|,.<>/?`~]/.test(pw)) return 'Must contain at least 1 special character.';
  return '';
};

export const RegisterPage = () => {
  const { campusConfig } = useCampusConfig();
  const { register } = useAuth();
  const navigate = useNavigate();

  const [formData, setFormData] = useState({
    fullName: '',
    email: '',
    universityRollNo: '',
    department: '',
    year: '',
    section: '',
    phoneNumber: '',
    password: '',
    confirmPassword: ''
  });

  const [fieldErrors, setFieldErrors] = useState({});
  const [formError, setFormError] = useState('');
  const [unverifiedRecoveryEmail, setUnverifiedRecoveryEmail] = useState('');
  const [success, setSuccess] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);

  const validateSingleField = (name, value, currentForm) => {
    const trimmed = typeof value === 'string' ? value.trim() : value;
    switch (name) {
      case 'fullName':
        if (!trimmed) return 'Full name is required.';
        if (trimmed.length < 2) return 'Full name must be at least 2 characters.';
        return '';
      case 'email': {
        if (!trimmed) return 'Email address is required.';
        if (!EMAIL_REGEX.test(trimmed)) return 'Enter a valid email address.';
        if (campusConfig.allowedEmailDomains?.length > 0) {
          const domain = trimmed.split('@')[1]?.toLowerCase();
          const ok = campusConfig.allowedEmailDomains.some(
            (d) => domain === d || domain?.endsWith(`.${d}`)
          );
          if (!ok) {
            return `Email must use an allowed domain (${campusConfig.allowedEmailDomains.join(', ')}).`;
          }
        }
        return '';
      }
      case 'universityRollNo': {
        const cleanRoll = String(trimmed || '').toUpperCase();
        if (!cleanRoll) return 'University roll number is required.';
        if (!ROLL_REGEX.test(cleanRoll)) return 'Roll number must be 6-20 alphanumeric characters.';
        return '';
      }
      case 'department':
        if (!trimmed) return 'Please select your department.';
        return '';
      case 'year':
        if (!trimmed) return 'Please select your academic year.';
        return '';
      case 'section':
        if (!trimmed) return 'Please select your section.';
        return '';
      case 'phoneNumber': {
        const digits = String(trimmed || '').replace(/\s+/g, '');
        if (!digits) return 'Phone number is required.';
        if (!PHONE_REGEX.test(digits)) return 'Enter a valid 10-digit mobile number.';
        return '';
      }
      case 'password':
        return validatePasswordPolicy(value);
      case 'confirmPassword':
        if (!value) return 'Please confirm your password.';
        if (value !== currentForm.password) return 'Passwords do not match.';
        return '';
      default:
        return '';
    }
  };

  const handleChange = (e) => {
    const { name, value } = e.target;
    const updated = { ...formData, [name]: value };
    setFormData(updated);

    const errMsg = validateSingleField(name, value, updated);
    setFieldErrors((prev) => {
      const next = { ...prev, [name]: errMsg };
      if (name === 'password' && updated.confirmPassword) {
        next.confirmPassword = validateSingleField('confirmPassword', updated.confirmPassword, updated);
      }
      return next;
    });
  };

  const validateAll = () => {
    const nextErrors = {};
    const fields = [
      'fullName',
      'email',
      'universityRollNo',
      'department',
      'year',
      'section',
      'phoneNumber',
      'password',
      'confirmPassword'
    ];
    fields.forEach((f) => {
      const msg = validateSingleField(f, formData[f], formData);
      if (msg) nextErrors[f] = msg;
    });
    setFieldErrors(nextErrors);
    return Object.keys(nextErrors).length === 0;
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (submitting) return;

    setFormError('');
    setSuccess('');
    setUnverifiedRecoveryEmail('');

    if (!validateAll()) {
      setFormError('Please correct the highlighted fields before submitting.');
      return;
    }

    setSubmitting(true);

    try {
      const payload = {
        fullName: formData.fullName.trim(),
        email: formData.email.trim().toLowerCase(),
        universityRollNo: formData.universityRollNo.trim().toUpperCase(),
        ...(formData.course ? { course: formData.course } : {}),
        department: formData.department,
        year: Number(formData.year),
        section: formData.section.trim().toUpperCase(),
        phoneNumber: formData.phoneNumber.replace(/\s+/g, '').trim(),
        password: formData.password,
        confirmPassword: formData.confirmPassword
      };

      const data = await register(payload);
      sessionStorage.setItem('pendingVerificationEmail', payload.email);
      setSuccess(data.message || 'Registration successful! A 6-digit OTP has been sent to your email.');

      setTimeout(() => {
        navigate(`/verify-email?email=${encodeURIComponent(payload.email)}`);
      }, 1200);
    } catch (err) {
      const resData = err.response?.data;
      if (Array.isArray(resData?.errors)) {
        const mapped = {};
        resData.errors.forEach((item) => {
          if (item.field && item.message) mapped[item.field] = item.message;
        });
        setFieldErrors((prev) => ({ ...prev, ...mapped }));
      }
      if (resData?.requiresVerification && resData?.email) {
        sessionStorage.setItem('pendingVerificationEmail', resData.email);
        setUnverifiedRecoveryEmail(resData.email);
      }
      setFormError(resData?.message || 'Registration failed. Please inspect your inputs and try again.');
    } finally {
      setSubmitting(false);
    }
  };

  const courseOptions = campusConfig.courses || [];
  const activeCourseRule =
    formData.course && Array.isArray(campusConfig.academicStructure)
      ? campusConfig.academicStructure.find((r) => r.course === formData.course)
      : null;
  const departmentOptions = (
    activeCourseRule?.departments?.length ? activeCourseRule.departments : campusConfig.departments || []
  ).filter((d) => d !== 'Administration');
  const yearOptions = activeCourseRule?.academicYears?.length
    ? activeCourseRule.academicYears
    : campusConfig.academicYears || [1, 2, 3, 4];
  const sectionOptions = activeCourseRule?.sections?.length
    ? activeCourseRule.sections
    : campusConfig.sections || ['A', 'B', 'C', 'D', 'E', 'F'];

  return (
    <div className="min-h-[calc(100vh-8rem)] flex items-center justify-center px-4 py-10 bg-slate-50">
      <motion.div
        initial={{ opacity: 0, y: 8 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.25 }}
        className="w-full max-w-2xl bg-white p-6 sm:p-8 rounded-2xl shadow-sm border border-slate-200"
      >
        <div className="text-center mb-6 pb-4 border-b border-slate-100">
          <h1 className="text-2xl font-black text-academic-navy tracking-tight">Student Registration</h1>
          <p className="text-xs text-slate-500 mt-1">
            Register for {campusConfig.campusName} using your official academic details. All fields marked * are mandatory.
          </p>
        </div>

        {formError && (
          <div className="mb-5 p-3.5 rounded-xl bg-red-50 border border-red-200 text-red-700 text-xs space-y-2">
            <div className="flex items-start space-x-2.5">
              <AlertCircle className="w-4 h-4 flex-shrink-0 mt-0.5 text-academic-error" />
              <span>{formError}</span>
            </div>
            {unverifiedRecoveryEmail && (
              <div className="pl-6">
                <Link
                  to={`/verify-email?email=${encodeURIComponent(unverifiedRecoveryEmail)}`}
                  className="inline-flex items-center px-3 py-1.5 rounded-lg bg-academic-navy text-white font-semibold text-xs hover:bg-slate-800"
                >
                  Continue to OTP Verification &rarr;
                </Link>
              </div>
            )}
          </div>
        )}

        {success && (
          <div className="mb-5 p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 flex items-start space-x-2.5 text-emerald-800 text-xs">
            <CheckCircle className="w-4 h-4 flex-shrink-0 mt-0.5 text-emerald-600" />
            <span>{success}</span>
          </div>
        )}

        <form onSubmit={handleSubmit} noValidate className="space-y-4 text-xs">
          {/* Full Name & Email */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="fullName" className="block font-semibold text-slate-700 mb-1">
                Full Name <span className="text-academic-error">*</span>
              </label>
              <div className="relative">
                <User className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
                <input
                  id="fullName"
                  type="text"
                  name="fullName"
                  required
                  value={formData.fullName}
                  onChange={handleChange}
                  placeholder="Enter your full name"
                  className={`w-full pl-9 pr-3 py-2 rounded-lg border focus:outline-none focus:ring-2 focus:ring-academic-blue ${
                    fieldErrors.fullName ? 'border-academic-error bg-red-50/30' : 'border-slate-300'
                  }`}
                />
              </div>
              {fieldErrors.fullName && (
                <p className="text-[11px] text-academic-error mt-1">{fieldErrors.fullName}</p>
              )}
            </div>

            <div>
              <label htmlFor="email" className="block font-semibold text-slate-700 mb-1">
                College Email <span className="text-academic-error">*</span>
              </label>
              <div className="relative">
                <Mail className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
                <input
                  id="email"
                  type="email"
                  name="email"
                  required
                  value={formData.email}
                  onChange={handleChange}
                  placeholder={
                    campusConfig.allowedEmailDomains?.[0]
                      ? `student@${campusConfig.allowedEmailDomains[0]}`
                      : 'student@college.edu'
                  }
                  className={`w-full pl-9 pr-3 py-2 rounded-lg border focus:outline-none focus:ring-2 focus:ring-academic-blue ${
                    fieldErrors.email ? 'border-academic-error bg-red-50/30' : 'border-slate-300'
                  }`}
                />
              </div>
              {fieldErrors.email && (
                <p className="text-[11px] text-academic-error mt-1">{fieldErrors.email}</p>
              )}
            </div>
          </div>

          {/* University Roll Number & Phone Number */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="universityRollNo" className="block font-semibold text-slate-700 mb-1">
                University Roll Number <span className="text-academic-error">*</span>
              </label>
              <input
                id="universityRollNo"
                type="text"
                name="universityRollNo"
                required
                value={formData.universityRollNo}
                onChange={handleChange}
                placeholder="e.g. 2100290100045"
                className={`w-full px-3 py-2 rounded-lg border uppercase font-mono focus:outline-none focus:ring-2 focus:ring-academic-blue ${
                  fieldErrors.universityRollNo ? 'border-academic-error bg-red-50/30' : 'border-slate-300'
                }`}
              />
              {fieldErrors.universityRollNo && (
                <p className="text-[11px] text-academic-error mt-1">{fieldErrors.universityRollNo}</p>
              )}
            </div>

            <div>
              <label htmlFor="phoneNumber" className="block font-semibold text-slate-700 mb-1">
                Phone Number (10 digits) <span className="text-academic-error">*</span>
              </label>
              <div className="relative">
                <Phone className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
                <input
                  id="phoneNumber"
                  type="tel"
                  name="phoneNumber"
                  required
                  value={formData.phoneNumber}
                  onChange={handleChange}
                  placeholder="10-digit mobile number"
                  className={`w-full pl-9 pr-3 py-2 rounded-lg border focus:outline-none focus:ring-2 focus:ring-academic-blue ${
                    fieldErrors.phoneNumber ? 'border-academic-error bg-red-50/30' : 'border-slate-300'
                  }`}
                />
              </div>
              {fieldErrors.phoneNumber && (
                <p className="text-[11px] text-academic-error mt-1">{fieldErrors.phoneNumber}</p>
              )}
            </div>
          </div>

          {/* Program / Course (Optional if configured) */}
          {courseOptions.length > 0 && (
            <div>
              <label htmlFor="course" className="block font-semibold text-slate-700 mb-1">
                Program / Course
              </label>
              <select
                id="course"
                name="course"
                value={formData.course || ''}
                onChange={(e) => {
                  const nextCourse = e.target.value;
                  setFormData((prev) => ({
                    ...prev,
                    course: nextCourse,
                    department: '',
                    year: '',
                    section: ''
                  }));
                }}
                className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white focus:outline-none focus:ring-2 focus:ring-academic-blue text-slate-800"
              >
                <option value="">Select Program / Course (Optional)</option>
                {courseOptions.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>
          )}

          {/* Department, Academic Year, Section */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label htmlFor="department" className="block font-semibold text-slate-700 mb-1">
                Department <span className="text-academic-error">*</span>
              </label>
              <select
                id="department"
                name="department"
                required
                value={formData.department}
                onChange={handleChange}
                className={`w-full px-3 py-2 rounded-lg border bg-white focus:outline-none focus:ring-2 focus:ring-academic-blue ${
                  fieldErrors.department ? 'border-academic-error bg-red-50/30' : 'border-slate-300'
                } ${!formData.department ? 'text-slate-400' : 'text-slate-800'}`}
              >
                <option value="">Select Department</option>
                {departmentOptions.map((d) => (
                  <option key={d} value={d} className="text-slate-800">
                    {d}
                  </option>
                ))}
              </select>
              {fieldErrors.department && (
                <p className="text-[11px] text-academic-error mt-1">{fieldErrors.department}</p>
              )}
            </div>

            <div>
              <label htmlFor="year" className="block font-semibold text-slate-700 mb-1">
                Academic Year <span className="text-academic-error">*</span>
              </label>
              <select
                id="year"
                name="year"
                required
                value={formData.year}
                onChange={handleChange}
                className={`w-full px-3 py-2 rounded-lg border bg-white focus:outline-none focus:ring-2 focus:ring-academic-blue ${
                  fieldErrors.year ? 'border-academic-error bg-red-50/30' : 'border-slate-300'
                } ${!formData.year ? 'text-slate-400' : 'text-slate-800'}`}
              >
                <option value="">Select Academic Year</option>
                {yearOptions.map((y) => (
                  <option key={y} value={y} className="text-slate-800">
                    Year {y}
                  </option>
                ))}
              </select>
              {fieldErrors.year && (
                <p className="text-[11px] text-academic-error mt-1">{fieldErrors.year}</p>
              )}
            </div>

            <div>
              <label htmlFor="section" className="block font-semibold text-slate-700 mb-1">
                Section <span className="text-academic-error">*</span>
              </label>
              <select
                id="section"
                name="section"
                required
                value={formData.section}
                onChange={handleChange}
                className={`w-full px-3 py-2 rounded-lg border bg-white focus:outline-none focus:ring-2 focus:ring-academic-blue ${
                  fieldErrors.section ? 'border-academic-error bg-red-50/30' : 'border-slate-300'
                } ${!formData.section ? 'text-slate-400' : 'text-slate-800'}`}
              >
                <option value="">Select Section</option>
                {sectionOptions.map((sec) => (
                  <option key={sec} value={sec} className="text-slate-800">
                    Section {sec}
                  </option>
                ))}
              </select>
              {fieldErrors.section && (
                <p className="text-[11px] text-academic-error mt-1">{fieldErrors.section}</p>
              )}
            </div>
          </div>

          {/* Password & Confirm Password */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="password" className="block font-semibold text-slate-700 mb-1">
                Password <span className="text-academic-error">*</span>
              </label>
              <div className="relative">
                <Lock className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
                <input
                  id="password"
                  type={showPassword ? 'text' : 'password'}
                  name="password"
                  required
                  value={formData.password}
                  onChange={handleChange}
                  placeholder="Min 8 chars, mixed case, digit & symbol"
                  className={`w-full pl-9 pr-9 py-2 rounded-lg border focus:outline-none focus:ring-2 focus:ring-academic-blue ${
                    fieldErrors.password ? 'border-academic-error bg-red-50/30' : 'border-slate-300'
                  }`}
                />
                <button
                  type="button"
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                  onClick={() => setShowPassword((prev) => !prev)}
                  className="absolute right-2.5 top-2 text-slate-400 hover:text-slate-700"
                >
                  {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
              {fieldErrors.password ? (
                <p className="text-[11px] text-academic-error mt-1">{fieldErrors.password}</p>
              ) : (
                <p className="text-[10px] text-slate-400 mt-1">
                  Must contain uppercase, lowercase, digit, and special character.
                </p>
              )}
            </div>

            <div>
              <label htmlFor="confirmPassword" className="block font-semibold text-slate-700 mb-1">
                Confirm Password <span className="text-academic-error">*</span>
              </label>
              <div className="relative">
                <Lock className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
                <input
                  id="confirmPassword"
                  type={showConfirmPassword ? 'text' : 'password'}
                  name="confirmPassword"
                  required
                  value={formData.confirmPassword}
                  onChange={handleChange}
                  placeholder="Re-enter your password"
                  className={`w-full pl-9 pr-9 py-2 rounded-lg border focus:outline-none focus:ring-2 focus:ring-academic-blue ${
                    fieldErrors.confirmPassword ? 'border-academic-error bg-red-50/30' : 'border-slate-300'
                  }`}
                />
                <button
                  type="button"
                  aria-label={showConfirmPassword ? 'Hide confirm password' : 'Show confirm password'}
                  onClick={() => setShowConfirmPassword((prev) => !prev)}
                  className="absolute right-2.5 top-2 text-slate-400 hover:text-slate-700"
                >
                  {showConfirmPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
              {fieldErrors.confirmPassword && (
                <p className="text-[11px] text-academic-error mt-1">{fieldErrors.confirmPassword}</p>
              )}
            </div>
          </div>

          <button
            type="submit"
            disabled={submitting}
            className="w-full mt-2 py-2.5 rounded-lg bg-academic-navy hover:bg-slate-800 text-white font-semibold text-xs shadow-sm transition-colors flex items-center justify-center space-x-2 disabled:opacity-50"
          >
            <span>{submitting ? 'Creating Student Account...' : 'Register & Send Verification OTP'}</span>
            {!submitting && <ArrowRight className="w-4 h-4" />}
          </button>
        </form>

        <div className="flex flex-col sm:flex-row items-center justify-between text-xs text-slate-500 mt-5 pt-4 border-t border-slate-100 gap-2">
          <span>
            Already verified?{' '}
            <Link to="/login" className="font-semibold text-academic-blue hover:underline">
              Sign In
            </Link>
          </span>
          <span>
            Need to enter an OTP?{' '}
            <Link to="/verify-email" className="font-semibold text-academic-blue hover:underline">
              Verify Email
            </Link>
          </span>
        </div>
      </motion.div>
    </div>
  );
};
