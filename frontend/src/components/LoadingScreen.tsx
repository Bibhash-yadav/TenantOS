
import React from 'react';

export default function LoadingScreen() {
  return (
    <main className="ios-loading-screen">
      <div className="ios-loading-orb ios-orb-one" />
      <div className="ios-loading-orb ios-orb-two" />

      <div className="ios-loading-content">

        <div className="ios-logo-container">
          <div className="ios-logo-glow" />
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

        <div className="ios-loader-container">
          <div className="ios-loader-ring" />
          <div className="ios-loader-center" />
        </div>

        <div className="ios-loading-status">
          <span className="ios-status-dot" />
          <span>Preparing your workspace</span>
          <span className="ios-loading-dots">
            <i>.</i><i>.</i><i>.</i>
          </span>
        </div>

        <div className="ios-progress-track">
          <div className="ios-progress-fill" />
        </div>

        <p className="ios-loading-footer">
          Everything you need, beautifully connected.
        </p>
      </div>

      <div className="ios-loading-bottom">
        POWERED BY TENANTOS
      </div>
    </main>
  );
}
