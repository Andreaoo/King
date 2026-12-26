import React from "react";
import { createRoot } from "react-dom/client";
import App from "./App.jsx";
import Splash from "./Splash.jsx";
import { installExitGuard } from "./exitGuard.js";
installExitGuard();
createRoot(document.getElementById("root")).render(<><App /><Splash /></>);
