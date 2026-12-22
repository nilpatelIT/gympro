import React from "react";
import ReactDOM from "react-dom/client";
import { BrowserRouter } from "react-router-dom";
import App from "./App.jsx";
import { AuthProvider } from "./context/AuthContext.jsx";
import { ToastProvider } from "./context/ToastContext.jsx";
import "./index.css";
import "./theme.css";
import "./styles/stage2.css";
import "./styles/stage3.css";
import "./styles/stage4.css";
import "./styles/stage5.css";
import "./styles/stage6.css";
import "./styles/stage7.css";
import "./styles/feedback.css";
import "./styles/sidebartoggle.css";
import "./styles/navpro.css";

ReactDOM.createRoot(document.getElementById("root")).render(
  <React.StrictMode>
    <BrowserRouter>
      <AuthProvider>
        <ToastProvider>
          <App />
        </ToastProvider>
      </AuthProvider>
    </BrowserRouter>
  </React.StrictMode>
);