import React from "react";
import ReactDOM from "react-dom/client";
import { SolarProvider } from "@solar-icons/react";
import App from "./App";
import "./styles.css";

ReactDOM.createRoot(document.getElementById("root") as HTMLElement).render(
  <React.StrictMode>
    <SolarProvider value={{ color: "currentColor", weight: "Linear" }}>
      <App />
    </SolarProvider>
  </React.StrictMode>,
);
