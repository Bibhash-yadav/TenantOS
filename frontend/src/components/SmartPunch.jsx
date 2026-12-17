
import { useEffect, useRef, useState } from 'react';
import QRCode from 'qrcode';
import api, { errMsg } from '../api';
import { useToast, Modal, fmtTime } from './ui.jsx';
import Icon from './Icon.jsx';
import { useAuth } from '../auth.jsx';
import { useT } from '../i18n.jsx';

const getPos = () =>
  new Promise((res, rej) =>
    navigator.geolocation
      ? navigator.geolocation.getCurrentPosition(
          (p) =>
            res({
              lat: p.coords.latitude,
              lng: p.coords.longitude,
              accuracy: p.coords.accuracy
            }),
          (e) =>
            rej(
              new Error(
                e.code === 1
                  ? 'Location permission denied'
                  : 'Could not get your location'
              )
            ),
          {
            enableHighAccuracy: true,
            timeout: 12000
          }
        )
      : rej(new Error('Location is not supported on this device'))
  );

/* Smart attendance: office / GPS geofence / QR / WFH check-in & out, break tracking, late & overtime display. */

export default function SmartPunch({ today, reload }) {
  const { can } = useAuth();
  const toast = useToast();
  const { t } = useT();

  const [mode, setMode] = useState('office');
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [scan, setScan] = useState(false);
  const [qr, setQr] = useState(null);

  const onBreak = today?.breaks?.some((b) => !b.end);
  const out = !!today?.checkOut;

  const go = async (path, body = {}) => {
    setBusy(true);

    try {
      await api.post(`/attendance/${path}`, body);
      reload();
    } catch (e) {
      toast(errMsg(e), 'err');
    } finally {
      setBusy(false);
    }
  };

  const checkIn = async () => {
    const body = { mode };

    if (mode === 'qr') {
      if (!code.trim()) {
        return toast(
          'Enter or scan the QR code shown at the office',
          'err'
        );
      }

      body.code = code.trim();
    }

    if (mode === 'gps' || mode === 'office' || mode === 'qr') {
      try {
        body.location = await getPos();
      } catch (e) {
        if (mode === 'gps') return toast(e.message, 'err');
      }
    }

    go('check-in', body);
  };

  const checkOut = async () => {
    let location;

    if (today?.mode !== 'wfh') {
      try {
        location = await getPos();
      } catch {}
    }

    go('check-out', { location });
  };

  const showQr = async () => {
    try {
      const { data } = await api.get('/attendance/qr');

      setQr({
        ...data,
        img: await QRCode.toDataURL(data.payload, {
          width: 280,
          margin: 1
        })
      });
    } catch (e) {
      toast(errMsg(e), 'err');
    }
  };

  const modes = [
    {
      key: 'office',
      label: 'Office',
      icon: 'building-2',
      description: 'Punch in from your workplace'
    },
    {
      key: 'gps',
      label: 'GPS',
      icon: 'map-pin',
      description: 'Verify your office location'
    },
    {
      key: 'qr',
      label: 'QR Code',
      icon: 'qr-code',
      description: 'Scan your office QR code'
    },
    {
      key: 'wfh',
      label: 'Work from home',
      icon: 'house',
      description: 'Punch in remotely'
    }
  ];

  return (
    <div className="smart-punch">
      {/* Header */}
      <div className="smart-punch-header">
        <div className="smart-punch-title">
          <div className="smart-punch-main-icon">
            <Icon name="fingerprint" size={23} />
          </div>

          <div>
            <h3>Attendance</h3>
            <p>Manage your daily work session</p>
          </div>
        </div>

        <div className="smart-live-status">
          <span className="smart-live-dot" />
          Live tracking
        </div>
      </div>

      {/* Attendance status */}
      <div className="smart-today-card">
        <div className="smart-today-heading">
          <div>
            <span className="smart-eyebrow">YOUR DAILY ACTIVITY</span>
            <h4>Today's Attendance</h4>
          </div>

          <div className={`smart-status-pill ${out ? 'completed' : today ? 'active' : 'pending'}`}>
            <span className="smart-status-indicator" />
            {out ? 'Completed' : today ? 'In progress' : 'Not started'}
          </div>
        </div>

        {today ? (
          <div className="smart-attendance-grid">
            <div className="smart-attendance-stat">
              <div className="smart-stat-icon indigo">
                <Icon name="log-in" size={17} />
              </div>

              <div>
                <span>Check in</span>
                <strong>{fmtTime(today.checkIn)}</strong>
              </div>
            </div>

            <div className="smart-attendance-stat">
              <div className="smart-stat-icon violet">
                <Icon name="log-out" size={17} />
              </div>

              <div>
                <span>Check out</span>
                <strong>{today.checkOut ? fmtTime(today.checkOut) : '--:--'}</strong>
              </div>
            </div>

            <div className="smart-attendance-stat">
              <div className="smart-stat-icon cyan">
                <Icon name="clock" size={17} />
              </div>

              <div>
                <span>Work mode</span>
                <strong className="capitalize">{today.mode || '--'}</strong>
              </div>
            </div>

            <div className="smart-attendance-stat">
              <div className="smart-stat-icon emerald">
                <Icon name="coffee" size={17} />
              </div>

              <div>
                <span>Break time</span>
                <strong>{today.breakMinutes || 0} min</strong>
              </div>
            </div>
          </div>
        ) : (
          <div className="smart-not-started">
            <div className="smart-not-started-icon">
              <Icon name="calendar-check" size={24} />
            </div>

            <div>
              <strong>Ready to start your day?</strong>
              <p>Select your attendance mode and check in.</p>
            </div>
          </div>
        )}

        {/* Additional status indicators */}
        {today && (
          <div className="smart-extra-status">
            {today.lateMinutes > 0 && (
              <span className="smart-alert late">
                <Icon name="clock-alert" size={14} />
                Late by {today.lateMinutes} min
              </span>
            )}

            {today.overtimeMinutes > 0 && (
              <span className="smart-alert overtime">
                <Icon name="timer" size={14} />
                OT {today.overtimeMinutes} min
              </span>
            )}

            {onBreak && (
              <span className="smart-alert late">
                <Icon name="coffee" size={14} />
                On break
              </span>
            )}
          </div>
        )}
      </div>

      {/* Check-in selection */}
      {!today && (
        <div className="smart-checkin-section">
          <div className="smart-section-heading">
            <div>
              <h4>Choose attendance mode</h4>
              <p>Select how you want to check in today.</p>
            </div>

            <span className="smart-step">STEP 01</span>
          </div>

          <div className="smart-mode-grid">
            {modes.map((m) => (
              <button
                type="button"
                key={m.key}
                onClick={() => setMode(m.key)}
                className={`smart-mode-card ${mode === m.key ? 'selected' : ''}`}
              >
                <div className="smart-mode-top">
                  <div className={`smart-mode-icon ${m.key}`}>
                    <Icon name={m.icon} size={19} />
                  </div>

                  <span className="smart-mode-radio">
                    {mode === m.key && <Icon name="check" size={12} />}
                  </span>
                </div>

                <strong>{t(m.label)}</strong>
                <span>{m.description}</span>
              </button>
            ))}
          </div>

          {/* QR input */}
          {mode === 'qr' && (
            <div className="smart-qr-entry">
              <div className="smart-qr-entry-heading">
                <div className="smart-qr-entry-icon">
                  <Icon name="qr-code" size={18} />
                </div>

                <div>
                  <strong>Office verification code</strong>
                  <p>Enter the 8-character code from your office QR.</p>
                </div>
              </div>

              <div className="smart-qr-controls">
                <input
                  className="input smart-qr-input"
                  placeholder="ENTER CODE"
                  maxLength={8}
                  value={code}
                  onChange={(e) =>
                    setCode(e.target.value.toUpperCase())
                  }
                />

                {'BarcodeDetector' in window && (
                  <button
                    type="button"
                    className="btn-ghost smart-scan-btn"
                    onClick={() => setScan(true)}
                  >
                    <Icon name="scan-qr-code" size={16} />
                    Scan QR
                  </button>
                )}
              </div>
            </div>
          )}

          {mode === 'gps' && (
            <div className="smart-info-note">
              <Icon name="map-pin" size={17} />
              <span>
                Your location is checked against the office geofence set by
                your company.
              </span>
            </div>
          )}

          {mode === 'office' && (
            <div className="smart-info-note">
              <Icon name="building-2" size={17} />
              <span>
                Your location may be used to verify your office attendance.
              </span>
            </div>
          )}

          <button
            type="button"
            className="smart-punch-button"
            disabled={busy}
            onClick={checkIn}
          >
            {busy ? (
              <Icon name="loader-circle" size={19} className="smart-spin" />
            ) : (
              <Icon name="fingerprint" size={20} />
            )}

            {busy ? 'Checking in...' : t('Check in')}

            {!busy && <Icon name="arrow-right" size={17} />}
          </button>
        </div>
      )}

      {/* Active session */}
      {today && (
        <div className="smart-session-section">
          <div className="smart-section-heading">
            <div>
              <h4>Your work session</h4>
              <p>Manage your break and attendance.</p>
            </div>

            <span className="smart-step">SESSION</span>
          </div>

          {!out ? (
            <div className="smart-session-actions">
              {!onBreak && (
                <button
                  type="button"
                  className="smart-session-button secondary"
                  disabled={busy}
                  onClick={() => go('break/start')}
                >
                  <span className="smart-session-action-icon">
                    <Icon name="coffee" size={19} />
                  </span>

                  <span>
                    <strong>Start break</strong>
                    <small>Take a short break</small>
                  </span>

                  <Icon name="chevron-right" size={17} />
                </button>
              )}

              {onBreak && (
                <button
                  type="button"
                  className="smart-session-button break-active"
                  disabled={busy}
                  onClick={() => go('break/end')}
                >
                  <span className="smart-session-action-icon">
                    <Icon name="play" size={19} />
                  </span>

                  <span>
                    <strong>End break</strong>
                    <small>Resume your work session</small>
                  </span>

                  <Icon name="chevron-right" size={17} />
                </button>
              )}

              <button
                type="button"
                className="smart-session-button checkout"
                disabled={busy || onBreak}
                onClick={checkOut}
              >
                <span className="smart-session-action-icon">
                  <Icon name="log-out" size={19} />
                </span>

                <span>
                  <strong>Check out</strong>
                  <small>Finish today's work session</small>
                </span>

                <Icon name="chevron-right" size={17} />
              </button>
            </div>
          ) : (
            <div className="smart-completed-card">
              <div className="smart-completed-icon">
                <Icon name="check-check" size={23} />
              </div>

              <div>
                <strong>Work session completed!</strong>
                <p>
                  Worked {(today.workMinutes / 60).toFixed(1)} hours today.
                  See you tomorrow!
                </p>
              </div>
            </div>
          )}
        </div>
      )}

      {/* QR management */}
      {can('attendance.manage') && (
        <button
          type="button"
          className="smart-admin-qr"
          onClick={showQr}
        >
          <span className="smart-admin-qr-icon">
            <Icon name="qr-code" size={17} />
          </span>

          <span>
            <strong>Office QR code</strong>
            <small>Generate today's employee check-in code</small>
          </span>

          <Icon name="arrow-up-right" size={16} />
        </button>
      )}

      {/* QR display */}
      {qr && (
        <Modal title="Office QR code" onClose={() => setQr(null)}>
          <div className="smart-qr-modal">
            <div className="smart-qr-modal-heading">
              <span className="smart-qr-modal-icon">
                <Icon name="qr-code" size={20} />
              </span>

              <div>
                <strong>Office check-in QR</strong>
                <p>Today's employee attendance code</p>
              </div>
            </div>

            <div className="smart-qr-image">
              <img
                src={qr.img}
                alt="Office attendance QR code"
                width="280"
                height="280"
              />
            </div>

            <div className="smart-qr-code-value">
              <span>VERIFICATION CODE</span>
              <strong>{qr.code}</strong>
            </div>

            <div className="smart-qr-validity">
              <Icon name="calendar-check" size={15} />
              Valid for {qr.date} only. Display it at reception.
              Employees can scan it or enter the code manually.
            </div>
          </div>
        </Modal>
      )}

      {/* QR scanner */}
      {scan && (
        <Scanner
          onClose={() => setScan(false)}
          onCode={(txt) => {
            const m = /^TOS:[a-f0-9]+:([A-Z0-9]{8})$/i.exec(txt);

            setCode((m ? m[1] : txt).slice(0, 8).toUpperCase());
            setScan(false);
          }}
        />
      )}
    </div>
  );
}

function Scanner({ onClose, onCode }) {
  const v = useRef(null);

  useEffect(() => {
    let stop = false;
    let stream;
    let timer;

    const det = new window.BarcodeDetector({
      formats: ['qr_code']
    });

    navigator.mediaDevices
      .getUserMedia({
        video: { facingMode: 'environment' }
      })
      .then((s) => {
        if (stop) {
          s.getTracks().forEach((x) => x.stop());
          return;
        }

        stream = s;

        if (!v.current) return;

        v.current.srcObject = s;
        v.current.play();

        timer = setInterval(async () => {
          try {
            const r = await det.detect(v.current);

            if (r[0] && !stop) {
              stop = true;
              onCode(r[0].rawValue);
            }
          } catch {}
        }, 400);
      })
      .catch(() => {
        if (!stop) onClose();
      });

    return () => {
      stop = true;
      clearInterval(timer);
      stream?.getTracks().forEach((x) => x.stop());
    };
  }, []);

  return (
    <Modal title="Scan QR code" onClose={onClose}>
      <div className="smart-scanner">
        <div className="smart-scanner-heading">
          <div className="smart-scanner-icon">
            <Icon name="scan-qr-code" size={20} />
          </div>

          <div>
            <strong>Scan office QR</strong>
            <p>Position the QR code inside the camera frame.</p>
          </div>
        </div>

        <div className="smart-scanner-video">
          <video
            ref={v}
            playsInline
            muted
            className="smart-scanner-camera"
          />

          <div className="smart-scanner-frame">
            <span />
            <span />
            <span />
            <span />
          </div>
        </div>

        <p className="smart-scanner-hint">
          <Icon name="camera" size={14} />
          Camera access is required to scan the code.
        </p>
      </div>
    </Modal>
  );
}
