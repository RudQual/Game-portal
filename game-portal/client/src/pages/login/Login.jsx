// client/src/pages/login/Login.jsx
import React, { useState } from 'react';
import api from '../../utils/api';
import { useLocation, useNavigate } from 'react-router-dom';
import './Login.css'; // Assuming you have some CSS for styling


const Login = ({ setLoggedInUser }) => {
  const [formData, setFormData] = useState({ email: '', password: '' });
  const [message, setMessage] = useState('');
  const navigate = useNavigate();
  const from = useLocation().state?.from || '/'; // back to the page that asked for the login

  const handleChange = (e) => {
    setFormData(prev => ({ ...prev, [e.target.name]: e.target.value }));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();

    try {
      const res = await api.post('/users/login', formData);

      // Store user & token
      localStorage.setItem('token', res.data.token);
      localStorage.setItem('user', JSON.stringify(res.data.user));
      setLoggedInUser(res.data.user);

      setMessage('Login successful!');
      navigate(from);
    } catch (err) {
      setMessage(err.response?.data?.message || "Can't reach the server. Check that it's running, then try again.");
    }
  };

  return (
    <div className="login-container">
      <form onSubmit={handleSubmit}>
        <h2>Login</h2>
        <input type="email" name="email" placeholder="Email" onChange={handleChange} required />
        <input type="password" name="password" placeholder="Password" onChange={handleChange} required />
        <button type="submit">Login</button>
        <p>{message}</p>
      </form>
    </div>
  );
};

export default Login;
