import React from "react";
import ReactDOM from "react-dom/client";
import axios from "axios";
import App from "./App.jsx";
import "./index.css";
import { BACKEND_URL } from "./config/api.js";
import { Authprovider } from "./context/Authprovider.jsx";
import { SocketProvider } from "./context/SocketContext.jsx";
import { CallProvider } from "./context/CallProvider.jsx";

axios.defaults.baseURL = BACKEND_URL;

ReactDOM.createRoot(document.getElementById("root")).render(
  <React.StrictMode>
    <Authprovider>
      <SocketProvider>
        <CallProvider>
          <App />
        </CallProvider>
      </SocketProvider>
    </Authprovider>
  </React.StrictMode>
);
