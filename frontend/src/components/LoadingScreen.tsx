
import React from 'react';

export default function LoadingScreen() {
  return (
    <main className="ios-loading-screen">
      <div className="ios-loading-background">
        <div className="ios-loading-glow ios-glow-one" />
        <div className="ios-loading-glow ios-glow-two" />
      </div>

      <div className="ios-loading-content">

        <div className="ios-logo-container">
          <img
            src="/logo.svg"
            alt="TenantOS"
            className="ios-loading-logo"
          />
        </div>

        <h1 className="ios-loading-title">TenantOS</h1>

        <p className="ios-loading-subtitle">
          Smart Workspace Management Platform
        </p>

        {/* Single smooth loading animation */}
        <div className="ios-loading-indicator">
          <div className="ios-loading-line" />
        </div>

        <p className="ios-loading-status">
          Preparing your workspace
          <span className="ios-loading-dots">
            <i>.</i><i>.</i><i>.</i>
          </span>
        </p>

      </div>

      <div className="ios-loading-bottom">
        <span>POWERED BY TENANTOS</span>
      </div>
    </main>
  );
}
