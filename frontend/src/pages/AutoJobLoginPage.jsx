import { useState } from 'react';
import { Eye, EyeOff, Lock, LogIn, Mail, MapPin, Phone, User } from 'lucide-react';
import { loginUser, registerUser, requestPasswordReset, resetPassword } from '../services/api';

function LogoMark({ compact = false }) {
  return (
    <div className={`flex items-center gap-4 ${compact ? 'justify-center' : ''}`}>
      <div className={`${compact ? 'h-12 w-12' : 'h-24 w-24'} relative flex items-center justify-center`}>
        <div className={`${compact ? 'rounded-2xl' : 'rounded-[1.8rem]'} absolute inset-0 bg-gradient-to-br from-fuchsia-400 via-violet-500 to-blue-500 shadow-[0_0_46px_rgba(168,85,247,0.45)]`} />
        <span className={`${compact ? 'text-3xl' : 'text-6xl'} relative font-black text-white`}>A</span>
        <Sparkle className="absolute -right-2 top-1 text-fuchsia-200" />
      </div>
      {!compact && (
        <div>
          <p className="text-5xl font-black leading-none text-white">
            Auto<span className="text-fuchsia-300">Job</span>
          </p>
          <p className="mt-3 text-2xl font-black tracking-[0.42em] text-blue-300">APPLY AI</p>
        </div>
      )}
    </div>
  );
}

function Sparkle({ className = '' }) {
  return (
    <span className={`text-3xl font-black ${className}`}>✦</span>
  );
}

function AuthInput({ icon: Icon, children }) {
  return (
    <label className="flex items-center gap-3 rounded-2xl border border-blue-300/35 bg-[#061331]/80 px-4 py-3 text-sm font-semibold text-blue-100 outline-none transition focus-within:border-fuchsia-400">
      <Icon className="text-blue-100/70" size={18} />
      {children}
    </label>
  );
}

export default function AutoJobLoginPage({ onAuth }) {
  const [mode, setMode] = useState(() => {
    const params = new URLSearchParams(window.location.search);
    return params.has('reset_code') || params.has('reset_token') ? 'reset' : 'login';
  });
  const [resetMessage, setResetMessage] = useState('');
  const [resetToken, setResetToken] = useState(() => {
    const params = new URLSearchParams(window.location.search);
    return params.get('reset_code') || params.get('reset_token') || '';
  });
  const [showPassword, setShowPassword] = useState(false);
  const [form, setForm] = useState({
    name: '',
    email: '',
    password: (() => {
      const params = new URLSearchParams(window.location.search);
      return '';
    })(),
    phone: '',
    location: 'Bengaluru, India',
  });
  const [remember, setRemember] = useState(true);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  const handleChange = (event) => {
    const { name, value } = event.target;
    const nextValue = name === 'phone' ? value.replace(/\D/g, '').slice(0, 10) : value;
    setForm((current) => ({ ...current, [name]: nextValue }));
    setSuccess('');
    setResetMessage('');
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    setLoading(true);
    setError('');
    setSuccess('');
    setResetMessage('');

    try {
      if (mode === 'forgot') {
        const res = await requestPasswordReset({ email: form.email });
        if (res.data?.reset_code) {
          setResetToken(res.data.reset_code);
          setForm((current) => ({ ...current, password: '' }));
          setMode('reset');
          setSuccess('Local reset code auto-filled. Set your new password below.');
        } else if (!res.data?.email_delivery_configured) {
          setResetMessage('Password reset email is not configured. Set SMTP in the backend or enable DEBUG for local reset codes.');
        } else {
          setResetMessage(res.message || 'If an account exists for that email, reset instructions have been sent.');
        }
        return;
      }

      if (mode === 'reset') {
        const result = await resetPassword({ token: resetToken, newPassword: form.password });
        setMode('login');
        setResetToken('');
        setForm((current) => ({ ...current, password: '' }));
        window.history.replaceState({}, '', window.location.pathname);
        setSuccess(result.message || 'Password reset. Log in with your new password.');
        return;
      }

      if (mode === 'register') {
        await registerUser({
          name: form.name,
          email: form.email,
          password: form.password,
          phone: form.phone,
          location: form.location,
        });
        setMode('login');
        setSuccess('Account created. Log in with your email and password.');
        return;
      }

      const data = await loginUser({ email: form.email, password: form.password });
      onAuth(data.data);
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setLoading(false);
    }
  };

  const inputClass = 'min-w-0 flex-1 bg-transparent text-white placeholder:text-blue-100/55 outline-none';
  const isRegister = mode === 'register';

  return (
    <div className="relative min-h-screen overflow-hidden bg-[#02071e] text-white">
      <img
        src="/jobbotlogin.png"
        alt=""
        className="absolute inset-0 h-full w-full object-cover"
      />
      <div className="absolute inset-0 bg-[linear-gradient(90deg,rgba(2,7,30,0.06),rgba(2,7,30,0.02)_55%,rgba(2,7,30,0.20))]" />

      <main className="relative z-10 flex h-screen items-center justify-end overflow-hidden px-6 py-6 lg:px-16 xl:px-28">
        <section className="flex w-full max-w-[420px] min-h-0 flex-col justify-center overflow-hidden">
          <div className="rounded-[1.35rem] border border-blue-400/35 bg-[#06102a]/72 p-4 shadow-[0_0_70px_rgba(37,99,235,0.18)] backdrop-blur-md">
            <div className="text-center">
              <LogoMark compact />
              <p className="mt-2 text-3xl font-black text-white">
                Auto<span className="text-fuchsia-300">Job</span>
              </p>
              <p className="mt-1 text-base font-black tracking-[0.42em] text-blue-300">APPLY AI</p>
              <h2 className="mt-4 text-2xl font-black text-white">{mode === 'forgot' ? 'Reset Password' : mode === 'reset' ? 'Choose New Password' : isRegister ? 'Create Account' : 'Welcome Back'}</h2>
              <p className="mt-1 text-sm text-blue-100/75">
                {mode === 'forgot' ? 'Enter your email to request a reset link' : mode === 'reset' ? 'Choose a new password for your account' : isRegister ? 'Start your AI-powered job journey' : 'Sign in to continue to your job journey'}
              </p>
            </div>

            <form className="mt-4 space-y-2.5" onSubmit={handleSubmit} autoComplete={isRegister ? 'on' : 'off'}>
              {mode === 'forgot' ? (
                <>
                  <AuthInput icon={Mail}>
                    <input type="email" name="email" value={form.email} onChange={handleChange} className={inputClass} placeholder="Email address" required />
                  </AuthInput>
                  {resetMessage && (
                    <div className="rounded-xl border border-emerald-500/35 bg-emerald-500/10 px-4 py-3 text-sm text-emerald-100">
                      {resetMessage}
                    </div>
                  )}
                </>
              ) : isRegister && (
                <>
                  <AuthInput icon={User}>
                    <input name="name" value={form.name} onChange={handleChange} className={inputClass} placeholder="Full name" required />
                  </AuthInput>
                  <AuthInput icon={Phone}>
                    <input type="tel" name="phone" value={form.phone} onChange={handleChange} inputMode="numeric" maxLength={10} className={inputClass} placeholder="10-digit mobile number" />
                  </AuthInput>
                </>
              )}

              {mode === 'reset' && (
                <AuthInput icon={Lock}>
                  <input
                    value={resetToken}
                    onChange={(event) => setResetToken(event.target.value.replace(/\D/g, '').slice(0, 6))}
                    className={inputClass}
                    placeholder="6-digit reset code"
                    autoComplete="one-time-code"
                    inputMode="numeric"
                    pattern="[0-9]{6}"
                    maxLength={6}
                    required
                  />
                </AuthInput>
              )}

              {mode !== 'forgot' && mode !== 'reset' && (
                <AuthInput icon={Mail}>
                  <input type="email" name="email" value={form.email} onChange={handleChange} autoComplete={isRegister ? 'email' : 'off'} className={inputClass} placeholder="Email or Phone Number" required />
                </AuthInput>
              )}

              {mode !== 'forgot' && (
                <AuthInput icon={Lock}>
                  <input type={showPassword ? 'text' : 'password'} name="password" value={form.password} onChange={handleChange} autoComplete={mode === 'reset' ? 'new-password' : isRegister ? 'new-password' : 'off'} className={inputClass} placeholder={mode === 'reset' ? 'New password' : 'Password'} minLength={6} required />
                  <button type="button" onClick={() => setShowPassword((visible) => !visible)} className="text-blue-100/60 hover:text-blue-100" aria-label={showPassword ? 'Hide password' : 'Show password'} title={showPassword ? 'Hide password' : 'Show password'}>
                    {showPassword ? <EyeOff size={19} /> : <Eye size={19} />}
                  </button>
                </AuthInput>
              )}

              {isRegister && (
                <AuthInput icon={MapPin}>
                  <input name="location" value={form.location} onChange={handleChange} className={inputClass} placeholder="Location" />
                </AuthInput>
              )}

              {mode === 'login' && (
                <div className="flex items-center justify-between text-xs">
                  <label className="inline-flex items-center gap-3 text-blue-100/80">
                    <input type="checkbox" checked={remember} onChange={(event) => setRemember(event.target.checked)} className="h-4 w-4 rounded border-blue-300 bg-blue-950 accent-blue-500" />
                    Remember me
                  </label>
                  <button type="button" onClick={() => { setMode('forgot'); setResetMessage(''); setError(''); setSuccess(''); }} className="font-black text-fuchsia-300">Forgot password?</button>
                </div>
              )}

              {error && <div className="rounded-xl border border-rose-500/35 bg-rose-500/10 px-4 py-3 text-sm text-rose-100">{error}</div>}
              {success && <div role="status" className="rounded-xl border border-emerald-500/35 bg-emerald-500/10 px-4 py-3 text-sm text-emerald-100">{success}</div>}

              <button type="submit" disabled={loading} className="flex w-full items-center justify-center gap-3 rounded-2xl bg-gradient-to-r from-blue-500 to-fuchsia-500 px-5 py-3 text-sm font-black text-white shadow-[0_0_36px_rgba(217,70,239,0.28)] transition disabled:cursor-not-allowed disabled:opacity-60">
                <LogIn size={20} />
                {loading ? 'Please wait...' : mode === 'forgot' ? 'Send Reset Link' : mode === 'reset' ? 'Save New Password' : isRegister ? 'Create Account' : 'Log In'}
              </button>
            </form>

            <div className="mt-4 text-center text-sm text-blue-100/75">
              {mode === 'forgot' || mode === 'reset' ? 'Remembered your password?' : isRegister ? 'Already have an account?' : "Don't have an account?"}
              <button type="button" onClick={() => { setMode(mode === 'login' ? 'register' : 'login'); setResetMessage(''); setResetToken(''); setError(''); setSuccess(''); }} className="ml-2 font-black text-fuchsia-300">
                {mode === 'login' ? 'Sign Up' : 'Log In'}
              </button>
            </div>
          </div>
        </section>
      </main>
    </div>
  );
}
