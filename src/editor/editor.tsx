import React from "react";
import { createRoot } from "react-dom/client";
import { WorkflowEditorApp } from "./components/WorkflowEditorApp";
import "./editor.css";

const root = document.getElementById("root");
if (!root) throw new Error("No #root element found");

createRoot(root).render(
  <React.StrictMode>
    <WorkflowEditorApp />
  </React.StrictMode>
);
