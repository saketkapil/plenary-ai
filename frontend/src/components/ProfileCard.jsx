"use client";

import React, { useState, useRef, useEffect } from 'react';
import styled from 'styled-components';
import {
    Mail, Building2, Globe, Calendar,
    LogOut, Pencil, Check, Loader2, Camera, X,
    Sun, Moon,
} from 'lucide-react';
import { useTheme } from '@/contexts/ThemeContext';

const STICKERS = ["🧑‍💼", "👩‍💼", "🧑‍💻", "👨‍💻", "🦊", "🐼", "🐧", "🤖"];

/**
 * @param {{
 *   name?: string;
 *   role?: string;
 *   company?: string;
 *   badge1?: string;
 *   badge2?: string;
 *   avatarInitial?: string;
 *   avatar?: string | null;
 *   avatarUrl?: string | null;
 *   email?: string;
 *   department?: string;
 *   timezone?: string;
 *   memberSince?: string;
 *   isEditing?: boolean;
 *   isSaving?: boolean;
 *   onEdit?: () => void;
 *   onSave?: () => void;
 *   onCancel?: () => void;
 *   onChangeEmail?: (val: string) => void;
 *   onChangeCompany?: (val: string) => void;
 *   onChangeRole?: (val: string) => void;
 *   onChangeDepartment?: (val: string) => void;
 *   onChangeTimezone?: (val: string) => void;
 *   onAvatarChange?: (val: string) => void;
 *   onSignOut?: () => void;
 * }} props
 */
const Card = ({
    name = 'Admin User',
    role = 'Executive Administrator',
    company = 'Plenary Executive Systems',
    badge1 = 'EXECUTIVE ADMIN',
    badge2 = 'Active Workspace',
    avatarInitial = 'A',
    avatar = null,
    avatarUrl = null,
    email = 'admin@example.com',
    department = 'Executive Strategy',
    timezone = 'UTC+05:30 (India Standard Time)',
    memberSince = 'July 2026',
    isEditing = false,
    isSaving = false,
    onEdit = () => { },
    onSave = () => { },
    onCancel = () => { },
    onChangeEmail = () => { },
    onChangeCompany = () => { },
    onChangeRole = () => { },
    onChangeDepartment = () => { },
    onChangeTimezone = () => { },
    onAvatarChange = () => { },
    onSignOut = () => { },
}) => {
    const initialAvatar = avatar || avatarUrl;
    const isInitialImage = initialAvatar && (initialAvatar.startsWith('data:') || initialAvatar.startsWith('http') || initialAvatar.startsWith('/'));
    const isInitialSticker = initialAvatar && !isInitialImage;

    const { theme, toggleTheme } = useTheme();
    const [internalEditing, setInternalEditing] = useState(false);
    const [avatarImage, setAvatarImage] = useState(isInitialImage ? initialAvatar : null);
    const [avatarSticker, setAvatarSticker] = useState(isInitialSticker ? initialAvatar : null);
    const [pickerOpen, setPickerOpen] = useState(false);
    const fileInputRef = useRef(null);

    useEffect(() => {
        const current = avatar || avatarUrl;
        if (current) {
            if (current.startsWith('data:') || current.startsWith('http') || current.startsWith('/')) {
                setAvatarImage(current);
                setAvatarSticker(null);
            } else {
                setAvatarSticker(current);
                setAvatarImage(null);
            }
        }
    }, [avatar, avatarUrl]);

    const activeEditing = isEditing !== undefined && isEditing !== false ? isEditing : internalEditing;

    const handleToggleEdit = () => {
        if (onEdit) onEdit();
        setInternalEditing((prev) => !prev);
    };

    const handleFileSelect = (e) => {
        const file = e.target.files?.[0];
        if (!file) return;
        const reader = new FileReader();
        reader.onload = (ev) => {
            const dataUrl = ev.target.result;
            setAvatarImage(dataUrl);
            setAvatarSticker(null);
            setPickerOpen(false);
            if (onAvatarChange) onAvatarChange(dataUrl);
        };
        reader.readAsDataURL(file);
    };

    const handleStickerSelect = (sticker) => {
        setAvatarSticker(sticker);
        setAvatarImage(null);
        setPickerOpen(false);
        if (onAvatarChange) onAvatarChange(sticker);
    };

    return (
        <StyledWrapper>
            <div className={`card ${theme === "dark" ? "card--dark" : "card--light"}`} data-theme={theme}>
                {/* Banner Graphic */}
                <div className="card__img">
                    <svg xmlns="http://www.w3.org/2000/svg" width="100%" height="100%" preserveAspectRatio="xMidYMid slice">
                        <rect fill="#FC726E" width="100%" height="100%" />
                        <defs>
                            <pattern patternUnits="userSpaceOnUse" id="b" width={300} height={250} x={0} y={0} viewBox="0 0 1080 900">
                                <g fillOpacity="0.35">
                                    <polygon fill="#444" points="90 150 0 300 180 300" />
                                    <polygon points="90 150 180 0 0 0" />
                                    <polygon fill="#AAA" points="270 150 360 0 180 0" />
                                    <polygon fill="#DDD" points="450 150 360 300 540 300" />
                                    <polygon fill="#999" points="450 150 540 0 360 0" />
                                    <polygon points="630 150 540 300 720 300" />
                                    <polygon fill="#DDD" points="630 150 720 0 540 0" />
                                    <polygon fill="#444" points="810 150 720 300 900 300" />
                                    <polygon fill="#FFF" points="810 150 900 0 720 0" />
                                    <polygon fill="#DDD" points="990 150 900 300 1080 300" />
                                    <polygon fill="#444" points="990 150 1080 0 900 0" />
                                    <polygon fill="#DDD" points="90 450 0 600 180 600" />
                                    <polygon points="90 450 180 300 0 300" />
                                    <polygon fill="#666" points="270 450 180 600 360 600" />
                                    <polygon fill="#AAA" points="270 450 360 300 180 300" />
                                    <polygon fill="#DDD" points="450 450 360 600 540 600" />
                                    <polygon fill="#999" points="450 450 540 300 360 300" />
                                    <polygon fill="#999" points="630 450 540 600 720 600" />
                                    <polygon fill="#FFF" points="630 450 720 300 540 300" />
                                    <polygon points="810 450 720 600 900 600" />
                                    <polygon fill="#DDD" points="810 450 900 300 720 300" />
                                    <polygon fill="#AAA" points="990 450 900 600 1080 600" />
                                    <polygon fill="#444" points="990 450 1080 300 900 300" />
                                    <polygon fill="#222" points="90 750 0 900 180 900" />
                                    <polygon points="270 750 180 900 360 900" />
                                    <polygon fill="#DDD" points="270 750 360 600 180 600" />
                                    <polygon points="450 750 540 600 360 600" />
                                    <polygon points="630 750 540 900 720 900" />
                                    <polygon fill="#444" points="630 750 720 600 540 600" />
                                    <polygon fill="#AAA" points="810 750 720 900 900 900" />
                                    <polygon fill="#666" points="810 750 900 600 720 600" />
                                    <polygon fill="#999" points="990 750 900 900 1080 900" />
                                    <polygon fill="#999" points="180 0 90 150 270 150" />
                                    <polygon fill="#444" points="360 0 270 150 450 150" />
                                    <polygon fill="#FFF" points="540 0 450 150 630 150" />
                                    <polygon points="900 0 810 150 990 150" />
                                    <polygon fill="#222" points="0 300 -90 450 90 450" />
                                    <polygon fill="#FFF" points="0 300 90 150 -90 150" />
                                    <polygon fill="#FFF" points="180 300 90 450 270 450" />
                                    <polygon fill="#666" points="180 300 270 150 90 150" />
                                    <polygon fill="#222" points="360 300 270 450 450 450" />
                                    <polygon fill="#FFF" points="360 300 450 150 270 150" />
                                    <polygon fill="#444" points="540 300 450 450 630 450" />
                                    <polygon fill="#222" points="540 300 630 150 450 150" />
                                    <polygon fill="#AAA" points="720 300 630 450 810 450" />
                                    <polygon fill="#666" points="720 300 810 150 630 150" />
                                    <polygon fill="#FFF" points="900 300 810 450 990 450" />
                                    <polygon fill="#999" points="900 300 990 150 810 150" />
                                    <polygon points="0 600 -90 750 90 750" />
                                    <polygon fill="#666" points="0 600 90 450 -90 450" />
                                    <polygon fill="#AAA" points="180 600 90 750 270 750" />
                                    <polygon fill="#444" points="180 600 270 450 90 450" />
                                    <polygon fill="#444" points="360 600 270 750 450 750" />
                                    <polygon fill="#999" points="360 600 450 450 270 450" />
                                    <polygon fill="#666" points="540 600 630 450 450 450" />
                                    <polygon fill="#222" points="720 600 630 750 810 750" />
                                    <polygon fill="#FFF" points="900 600 810 750 990 750" />
                                    <polygon fill="#222" points="900 600 990 450 810 450" />
                                    <polygon fill="#DDD" points="0 900 90 750 -90 750" />
                                    <polygon fill="#444" points="180 900 270 750 90 750" />
                                    <polygon fill="#FFF" points="360 900 450 750 270 750" />
                                    <polygon fill="#AAA" points="540 900 630 750 450 750" />
                                    <polygon fill="#FFF" points="720 900 810 750 630 750" />
                                    <polygon fill="#222" points="900 900 990 750 810 750" />
                                    <polygon fill="#222" points="1080 300 990 450 1170 450" />
                                    <polygon fill="#FFF" points="1080 300 1170 150 990 150" />
                                    <polygon points="1080 600 990 750 1170 750" />
                                    <polygon fill="#666" points="1080 600 1170 450 990 450" />
                                    <polygon fill="#DDD" points="1080 900 1170 750 990 750" />
                                </g>
                            </pattern>
                        </defs>
                        <rect x={0} y={0} fill="url(#b)" width="100%" height="100%" />
                    </svg>
                </div>
                <div className="card__img-fade" />

                {/* Circular avatar with upload/sticker picker */}
                <div className="card__avatar">
                    <div className="card__avatar-circle" onClick={() => setPickerOpen(true)}>
                        {avatarImage ? (
                            <img src={avatarImage} alt="avatar" className="card__avatar-img" />
                        ) : avatarSticker ? (
                            <span className="card__avatar-sticker">{avatarSticker}</span>
                        ) : (
                            <span className="card__avatar-fallback">{avatarInitial}</span>
                        )}
                    </div>
                    <button
                        type="button"
                        className="card__avatar-camera"
                        onClick={() => setPickerOpen(true)}
                    >
                        <Camera size={13} />
                    </button>

                    {pickerOpen && (
                        <div className="card__avatar-picker">
                            <div className="card__avatar-picker-header">
                                <span>Choose avatar</span>
                                <button type="button" onClick={() => setPickerOpen(false)}>
                                    <X size={14} />
                                </button>
                            </div>

                            <button
                                type="button"
                                className="card__avatar-upload-btn"
                                onClick={() => fileInputRef.current?.click()}
                            >
                                <Camera size={14} /> Upload your own photo
                            </button>
                            <input
                                ref={fileInputRef}
                                type="file"
                                accept="image/*"
                                hidden
                                onChange={handleFileSelect}
                            />

                            <div className="card__avatar-sticker-label">Or pick a sticker</div>
                            <div className="card__avatar-sticker-grid">
                                {STICKERS.map((s) => (
                                    <button
                                        type="button"
                                        key={s}
                                        className="card__avatar-sticker-option"
                                        onClick={() => handleStickerSelect(s)}
                                    >
                                        {s}
                                    </button>
                                ))}
                            </div>
                        </div>
                    )}
                </div>

                {/* Content Container */}
                <div className="card__content">
                    <div className="card__title">{name}</div>
                    <div className="card__subtitle">
                        {role} · <span className="card__company">{company}</span>
                    </div>

                    {(badge1 || badge2) && (
                        <div className="card__badges">
                            {badge1 && <span className="card__badge card__badge--orange">{badge1}</span>}
                            {badge2 && (
                                <span className="card__badge card__badge--green">
                                    <span className="card__dot" />
                                    {badge2}
                                </span>
                            )}
                        </div>
                    )}

                    <div className="card__wrapper">
                        <button type="button" className="card__btn" onClick={handleToggleEdit}>
                            <Pencil size={13} strokeWidth={2.2} />
                            <span>{activeEditing ? 'Editing Profile...' : 'Edit Profile'}</span>
                        </button>
                        {/* Theme Toggle Button Switch */}
                        <div
                            role="switch"
                            aria-checked={theme === "dark"}
                            tabIndex={0}
                            id="theme-toggle-button"
                            className="card__theme-toggle"
                            onClick={toggleTheme}
                            onKeyDown={(e) => {
                                if (e.key === "Enter" || e.key === " ") {
                                    e.preventDefault();
                                    toggleTheme();
                                }
                            }}
                            title={theme === "dark" ? "Switch to Light Theme" : "Switch to Dark Theme"}
                            aria-label="Toggle light or dark theme"
                        >
                            <span className="card__toggle-label">Theme</span>
                            <div className="card__toggle-track">
                                <Sun size={11} className="card__toggle-track-icon card__toggle-track-icon--sun" />
                                <Moon size={11} className="card__toggle-track-icon card__toggle-track-icon--moon" />
                                <div className="card__toggle-thumb">
                                    {theme === "dark" ? (
                                        <Moon size={11} className="card__thumb-icon card__thumb-icon--moon" />
                                    ) : (
                                        <Sun size={11} className="card__thumb-icon card__thumb-icon--sun" />
                                    )}
                                </div>
                            </div>
                            <span className="card__toggle-mode-text">
                                {theme === "dark" ? "Dark" : "Light"}
                            </span>
                        </div>
                    </div>

                    <div className="card__divider" />

                    <div className="card__section-header">PROFILE & WORKSPACE DETAILS</div>

                    <div className="card__grid">
                        <div className={`card__grid-item ${activeEditing ? 'card__grid-item--editing' : ''}`}>
                            <div className="card__icon-wrap"><Mail size={19} strokeWidth={1.8} /></div>
                            <div className="card__grid-text">
                                <span className="card__grid-label">Email Address</span>
                                {activeEditing ? (
                                    <input type="email" value={email} onChange={(e) => onChangeEmail(e.target.value)} className="card__grid-input" placeholder="admin@example.com" />
                                ) : (
                                    <span className="card__grid-value">{email}</span>
                                )}
                            </div>
                        </div>

                        <div className={`card__grid-item ${activeEditing ? 'card__grid-item--editing' : ''}`}>
                            <div className="card__icon-wrap"><Building2 size={19} strokeWidth={1.8} /></div>
                            <div className="card__grid-text">
                                <span className="card__grid-label">Company / Organization</span>
                                {activeEditing ? (
                                    <input type="text" value={company} onChange={(e) => onChangeCompany(e.target.value)} className="card__grid-input" placeholder="Plenary Executive Systems" />
                                ) : (
                                    <span className="card__grid-value">{company}</span>
                                )}
                            </div>
                        </div>

                        <div className={`card__grid-item ${activeEditing ? 'card__grid-item--editing' : ''}`}>
                            <div className="card__icon-wrap"><Globe size={19} strokeWidth={1.8} /></div>
                            <div className="card__grid-text">
                                <span className="card__grid-label">Timezone & Locale</span>
                                {activeEditing ? (
                                    <input type="text" value={timezone} onChange={(e) => onChangeTimezone(e.target.value)} className="card__grid-input" placeholder="UTC+05:30 (India Standard Time)" />
                                ) : (
                                    <span className="card__grid-value">{timezone}</span>
                                )}
                            </div>
                        </div>

                        <div className="card__grid-item">
                            <div className="card__icon-wrap"><Calendar size={19} strokeWidth={1.8} /></div>
                            <div className="card__grid-text">
                                <span className="card__grid-label">Member Since</span>
                                <span className="card__grid-value">{memberSince}</span>
                            </div>
                        </div>
                    </div>

                    {activeEditing && (
                        <div className="card__edit-footer">
                            <button type="button" className="card__save-btn" onClick={onSave} disabled={isSaving}>
                                {isSaving ? (<><Loader2 size={13} className="spin" /><span>Saving...</span></>) : (<><Check size={13} /><span>Save Changes</span></>)}
                            </button>
                            <button type="button" className="card__cancel-btn" onClick={() => { if (onCancel) onCancel(); setInternalEditing(false); }}>
                                Cancel
                            </button>
                        </div>
                    )}

                    <div className="card__divider" />

                    <div className="card__footer">
                        <div className="card__footer-info">
                            <div className="card__footer-title">Active Session</div>
                            <div className="card__footer-desc">Sign out of your Plenary AI workspace on this device</div>
                        </div>
                        <button type="button" className="card__signout-btn" onClick={onSignOut}>
                            <LogOut size={14} />
                            <span>Sign Out</span>
                        </button>
                    </div>
                </div>
            </div>
        </StyledWrapper>
    );
};

const StyledWrapper = styled.div`
  display: flex;
  justify-content: center;
  width: 100%;

  .card {
    --main-color: #111827;
    --submain-color: #6b7280;
    --bg-color: #ffffff;
    --border-color: #e5e7eb;
    --card-shadow: 0 6px 32px rgba(0, 0, 0, 0.05);
    --grid-bg: #ffffff;
    --grid-border: #e7e5e4;
    --grid-hover-bg: #fafaf9;
    --divider-color: #e5e7eb;
    --input-color: #111827;
    --fade-gradient: linear-gradient(to bottom, rgba(255, 255, 255, 0) 0%, rgba(255, 255, 255, 0.8) 50%, #ffffff 100%);
    --avatar-border: #ffffff;
    --avatar-shadow: 0 10px 30px rgba(234, 88, 12, 0.32);
    --picker-bg: #ffffff;
    --picker-border: #e5e7eb;
    --picker-text: #111827;
    --picker-shadow: 0 12px 32px rgba(0, 0, 0, 0.14);
    --sticker-bg: #fafaf9;
    --section-header-color: #78716c;
    --signout-bg: #ffe4e6;
    --signout-color: #f43f5e;
    --signout-border: #fecdd3;
    --signout-hover-bg: #fecdd3;
    --signout-hover-color: #e11d48;
    --cancel-border: #e5e7eb;
    --cancel-color: #6b7280;
    --cancel-hover-bg: #f3f4f6;
    --cancel-hover-color: #111827;
    --badge-green-bg: #ecfdf5;
    --badge-green-color: #059669;
    --badge-green-border: rgba(16, 185, 129, 0.28);
    --edit-btn-border: #e8734a;
    --edit-btn-color: #e8734a;
    --edit-btn-bg: transparent;
    --edit-btn-hover-bg: rgba(232, 115, 74, 0.1);
    --edit-btn-hover-border: #d8633a;
    --edit-btn-hover-color: #d8633a;
    --toggle-wrap-bg: #ffffff;
    --toggle-wrap-border: #e2e8f0;
    --toggle-track-bg: #e2e8f0;
    --toggle-track-border: #cbd5e1;
    --toggle-thumb-bg: #ffffff;
    --toggle-thumb-shadow: 0 2px 5px rgba(0, 0, 0, 0.18);
    --toggle-text-color: #475569;
    font-family: system-ui, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Oxygen, Ubuntu, Cantarell, 'Open Sans', 'Helvetica Neue', sans-serif;
    position: relative;
    width: 100%;
    max-width: 1080px;
    display: flex;
    flex-direction: column;
    align-items: center;
    border-radius: 28px;
    background: var(--bg-color);
    border: 1px solid var(--border-color);
    box-shadow: var(--card-shadow);
    overflow: visible;
    transition: all 0.3s ease;
  }

  /* ── Dark Theme Overrides for User Modal ── */
  .card.card--dark,
  [data-theme="dark"] .card {
    --main-color: #F8FAFC;
    --submain-color: #94A3B8;
    --bg-color: #0d1017;
    --border-color: rgba(255, 255, 255, 0.09);
    --card-shadow: 0 20px 50px -10px rgba(0, 0, 0, 0.85), 0 0 1px 1px rgba(255, 255, 255, 0.08);
    --grid-bg: rgba(18, 22, 33, 0.88);
    --grid-border: rgba(255, 255, 255, 0.08);
    --grid-hover-bg: rgba(26, 32, 48, 0.96);
    --divider-color: rgba(255, 255, 255, 0.08);
    --input-color: #F8FAFC;
    --fade-gradient: linear-gradient(to bottom, rgba(13, 16, 23, 0) 0%, rgba(13, 16, 23, 0.82) 55%, #0d1017 100%);
    --avatar-border: #0d1017;
    --avatar-shadow: 0 10px 30px rgba(0, 0, 0, 0.6), 0 0 24px rgba(234, 88, 12, 0.3);
    --picker-bg: #111420;
    --picker-border: rgba(255, 255, 255, 0.12);
    --picker-text: #F8FAFC;
    --picker-shadow: 0 18px 48px rgba(0, 0, 0, 0.75);
    --sticker-bg: rgba(255, 255, 255, 0.05);
    --section-header-color: #d97706;
    --signout-bg: rgba(244, 63, 94, 0.12);
    --signout-color: #fb7185;
    --signout-border: rgba(244, 63, 94, 0.28);
    --signout-hover-bg: rgba(244, 63, 94, 0.22);
    --signout-hover-color: #fda4af;
    --cancel-border: rgba(255, 255, 255, 0.12);
    --cancel-color: #94A3B8;
    --cancel-hover-bg: rgba(255, 255, 255, 0.08);
    --cancel-hover-color: #F8FAFC;
    --badge-green-bg: rgba(16, 185, 129, 0.12);
    --badge-green-color: #34d399;
    --badge-green-border: rgba(16, 185, 129, 0.32);
    --edit-btn-border: #ea580c;
    --edit-btn-color: #fb923c;
    --edit-btn-bg: rgba(234, 88, 12, 0.08);
    --edit-btn-hover-bg: rgba(234, 88, 12, 0.18);
    --edit-btn-hover-border: #f97316;
    --edit-btn-hover-color: #fed7aa;
    --toggle-wrap-bg: rgba(18, 22, 33, 0.95);
    --toggle-wrap-border: rgba(255, 255, 255, 0.1);
    --toggle-track-bg: #141724;
    --toggle-track-border: rgba(245, 158, 11, 0.4);
    --toggle-thumb-bg: linear-gradient(135deg, #f59e0b, #d97706);
    --toggle-thumb-shadow: 0 0 10px rgba(245, 158, 11, 0.55);
    --toggle-text-color: #f1f5f9;
  }

  .card__img {
    height: 175px;
    width: 100%;
    position: relative;
    overflow: hidden;
    border-radius: 28px 28px 0 0;
  }

  .card__img-fade {
    position: absolute;
    top: 115px;
    left: 0;
    right: 0;
    height: 60px;
    background: var(--fade-gradient);
    z-index: 1;
    pointer-events: none;
    transition: background 0.3s ease;
  }

  .card__img svg {
    height: 100%;
    width: 100%;
  }

  .card__avatar {
    position: absolute;
    top: 119px;
    width: 116px;
    height: 116px;
    display: flex;
    justify-content: center;
    align-items: center;
    z-index: 3;
  }

  @media (min-width: 640px) {
    .card__avatar {
      top: 115px;
      width: 124px;
      height: 124px;
    }
  }

  .card__avatar-circle {
    width: 112px;
    height: 112px;
    border-radius: 50%;
    background: linear-gradient(135deg, #dc2626 0%, #ea580c 50%, #e8734a 100%);
    border: 5px solid var(--avatar-border);
    box-shadow: var(--avatar-shadow);
    display: flex;
    justify-content: center;
    align-items: center;
    color: #ffffff;
    overflow: hidden;
    cursor: pointer;
    transition: transform 0.2s ease, border-color 0.3s ease, box-shadow 0.3s ease;
  }

  @media (min-width: 640px) {
    .card__avatar-circle {
      width: 120px;
      height: 120px;
      border: 6px solid var(--avatar-border);
    }
  }

  .card__avatar-circle:hover {
    transform: scale(1.03);
  }

  .card__avatar-img {
    width: 100%;
    height: 100%;
    object-fit: cover;
  }

  .card__avatar-sticker {
    font-size: 46px;
    line-height: 1;
  }

  .card__avatar-fallback {
    font-size: 38px;
    font-weight: 700;
    font-family: Georgia, serif;
  }

  .card__avatar-camera {
    position: absolute;
    bottom: 2px;
    right: 2px;
    width: 26px;
    height: 26px;
    border-radius: 50%;
    background: #e8734a;
    border: 2px solid var(--avatar-border);
    color: #ffffff;
    display: flex;
    align-items: center;
    justify-content: center;
    cursor: pointer;
    z-index: 4;
    transition: border-color 0.3s ease, background 0.2s ease;
  }

  .card__avatar-camera:hover {
    background: #d8633a;
  }

  .card__avatar-picker {
    position: absolute;
    top: 112px;
    left: 50%;
    transform: translateX(-50%);
    width: 240px;
    background: var(--picker-bg);
    border: 1px solid var(--picker-border);
    border-radius: 16px;
    box-shadow: var(--picker-shadow);
    padding: 14px;
    z-index: 10;
    text-align: left;
    transition: all 0.3s ease;
  }

  .card__avatar-picker-header {
    display: flex;
    align-items: center;
    justify-content: space-between;
    font-size: 12.5px;
    font-weight: 700;
    color: var(--picker-text);
    margin-bottom: 10px;
  }

  .card__avatar-picker-header button {
    background: none;
    border: none;
    cursor: pointer;
    color: var(--submain-color);
    transition: color 0.15s ease;
  }

  .card__avatar-picker-header button:hover {
    color: var(--main-color);
  }

  .card__avatar-upload-btn {
    width: 100%;
    display: flex;
    align-items: center;
    gap: 8px;
    justify-content: center;
    padding: 8px 10px;
    border-radius: 10px;
    border: 1.5px solid #e8734a;
    color: #e8734a;
    background: transparent;
    font-size: 12px;
    font-weight: 600;
    cursor: pointer;
    transition: all 0.2s ease;
  }

  .card__avatar-upload-btn:hover {
    background: rgba(232, 115, 74, 0.08);
  }

  .card__avatar-sticker-label {
    font-size: 11px;
    color: var(--submain-color);
    margin: 12px 0 6px 0;
  }

  .card__avatar-sticker-grid {
    display: grid;
    grid-template-columns: repeat(4, 1fr);
    gap: 6px;
  }

  .card__avatar-sticker-option {
    font-size: 20px;
    padding: 6px 0;
    border-radius: 8px;
    border: 1px solid var(--grid-border);
    background: var(--sticker-bg);
    cursor: pointer;
    transition: all 0.15s ease;
  }

  .card__avatar-sticker-option:hover {
    background: rgba(232, 115, 74, 0.15);
    border-color: #e8734a;
  }

  .card__content {
    width: 100%;
    padding: 0 30px 36px 30px;
    display: flex;
    flex-direction: column;
    align-items: center;
    box-sizing: border-box;
  }

  @media (min-width: 640px) {
    .card__content { padding: 0 52px 48px 52px; }
  }

  .card__title {
    margin-top: 64px;
    font-weight: 700;
    font-size: 24px;
    color: var(--main-color);
    text-align: center;
    letter-spacing: -0.015em;
    transition: color 0.3s ease;
  }

  @media (min-width: 640px) {
    .card__title {
      font-size: 26px;
      margin-top: 68px;
    }
  }

  .card__subtitle {
    margin-top: 6px;
    font-weight: 400;
    font-size: 14.5px;
    color: var(--submain-color);
    text-align: center;
    transition: color 0.3s ease;
  }

  .card__company { color: #e8734a; font-weight: 600; }
  .card.card--dark .card__company,
  [data-theme="dark"] .card__company { color: #f97316; }

  .card__badges {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: center;
    gap: 10px;
    margin-top: 14px;
  }

  .card__badge {
    font-size: 11.5px;
    font-weight: 600;
    padding: 4px 14px;
    border-radius: 9999px;
    letter-spacing: 0.02em;
    display: inline-flex;
    align-items: center;
    gap: 5px;
    transition: all 0.3s ease;
  }

  .card__badge--orange {
    background: rgba(232, 115, 74, 0.12);
    color: #e8734a;
    border: 1px solid rgba(232, 115, 74, 0.35);
  }
  .card.card--dark .card__badge--orange,
  [data-theme="dark"] .card__badge--orange {
    color: #fb923c;
    border-color: rgba(251, 146, 60, 0.4);
    background: rgba(251, 146, 60, 0.14);
  }

  .card__badge--green {
    background: var(--badge-green-bg);
    color: var(--badge-green-color);
    border: 1px solid var(--badge-green-border);
  }

  .card__dot { width: 6px; height: 6px; border-radius: 50%; background: #10b981; display: inline-block; }

  .card__wrapper {
    margin-top: 18px;
    display: flex;
    justify-content: center;
    align-items: center;
    gap: 14px;
    flex-wrap: wrap;
  }

  .card__btn {
    padding: 8px 22px;
    border: 1.5px solid var(--edit-btn-border);
    border-radius: 12px;
    font-weight: 600;
    font-size: 13px;
    color: var(--edit-btn-color);
    background: var(--edit-btn-bg);
    cursor: pointer;
    transition: all 0.2s ease;
    display: inline-flex;
    align-items: center;
    gap: 6px;
  }

  .card__btn:hover {
    background: var(--edit-btn-hover-bg);
    border-color: var(--edit-btn-hover-border);
    color: var(--edit-btn-hover-color);
    transform: translateY(-1px);
  }

  /* ── Theme Toggle Switch Design ── */
  .card__theme-toggle {
    display: inline-flex;
    align-items: center;
    gap: 9px;
    padding: 5px 14px 5px 12px;
    border-radius: 9999px;
    background: var(--toggle-wrap-bg);
    border: 1.5px solid var(--toggle-wrap-border);
    cursor: pointer;
    user-select: none;
    transition: all 0.25s ease;
    box-shadow: 0 1px 3px rgba(0, 0, 0, 0.05);
  }

  .card__theme-toggle:hover {
    border-color: rgba(245, 158, 11, 0.6);
    transform: translateY(-1px);
    box-shadow: 0 4px 14px rgba(245, 158, 11, 0.16);
  }

  .card__theme-toggle:focus-visible {
    outline: 2px solid #f59e0b;
    outline-offset: 2px;
  }

  .card__toggle-label {
    font-size: 11px;
    font-weight: 700;
    text-transform: uppercase;
    letter-spacing: 0.05em;
    color: var(--submain-color);
  }

  .card__toggle-track {
    position: relative;
    width: 50px;
    height: 26px;
    border-radius: 9999px;
    background: var(--toggle-track-bg);
    border: 1.5px solid var(--toggle-track-border);
    display: flex;
    align-items: center;
    justify-content: space-between;
    padding: 0 6px;
    box-sizing: border-box;
    transition: all 0.25s ease;
  }

  .card__toggle-track-icon {
    font-size: 11px;
    opacity: 0.55;
    transition: opacity 0.2s ease;
  }

  .card__toggle-track-icon--sun {
    color: #f59e0b;
  }

  .card__toggle-track-icon--moon {
    color: #38bdf8;
  }

  .card__toggle-thumb {
    position: absolute;
    top: 2px;
    left: 2px;
    width: 19px;
    height: 19px;
    border-radius: 50%;
    background: var(--toggle-thumb-bg);
    box-shadow: var(--toggle-thumb-shadow);
    display: flex;
    align-items: center;
    justify-content: center;
    transition: transform 0.28s cubic-bezier(0.34, 1.56, 0.64, 1), background 0.25s ease;
  }

  .card.card--dark .card__toggle-thumb,
  [data-theme="dark"] .card__toggle-thumb {
    transform: translateX(24px);
  }

  .card__thumb-icon {
    transition: transform 0.2s ease;
  }

  .card__thumb-icon--sun {
    color: #d97706;
  }

  .card__thumb-icon--moon {
    color: #ffffff;
  }

  .card__toggle-mode-text {
    font-size: 12.5px;
    font-weight: 700;
    color: var(--toggle-text-color);
    min-width: 34px;
    text-align: left;
  }

  .card__divider {
    width: 100%;
    height: 1px;
    background: var(--divider-color);
    margin: 28px 0 24px 0;
    transition: background 0.3s ease;
  }

  .card__section-header {
    width: 100%;
    text-align: left;
    font-family: Georgia, 'Times New Roman', serif;
    font-size: 13.5px;
    font-weight: 700;
    letter-spacing: 0.08em;
    color: var(--section-header-color);
    margin-bottom: 20px;
    text-transform: uppercase;
    transition: color 0.3s ease;
  }

  .card__grid { width: 100%; display: grid; grid-template-columns: 1fr; gap: 16px; }

  @media (min-width: 640px) {
    .card__grid { grid-template-columns: 1fr 1fr; gap: 20px; }
  }

  .card__grid-item {
    border: 1px solid var(--grid-border);
    border-radius: 32px;
    background: var(--grid-bg);
    padding: 16px 26px;
    display: flex;
    align-items: center;
    gap: 16px;
    box-sizing: border-box;
    transition: all 0.2s ease;
  }

  .card__grid-item:hover {
    border-color: rgba(232, 115, 74, 0.45);
    background: var(--grid-hover-bg);
  }

  .card__grid-item--editing {
    border-color: rgba(232, 115, 74, 0.5);
    background: rgba(232, 115, 74, 0.04);
    box-shadow: 0 0 0 2px rgba(232, 115, 74, 0.1);
  }

  .card__grid-input {
    width: 100%;
    margin-top: 2px;
    background: transparent;
    border: none;
    border-bottom: 1.5px solid #e8734a;
    font-size: 13.5px;
    font-weight: 600;
    color: var(--input-color);
    outline: none;
    padding: 2px 0;
    font-family: inherit;
    transition: color 0.3s ease;
  }

  .card__grid-input:focus { border-bottom-color: #d8633a; }

  .card__edit-footer { display: flex; align-items: center; justify-content: flex-end; gap: 10px; width: 100%; margin-top: 16px; }

  .card__save-btn {
    border-radius: 10px;
    background: #e8734a;
    color: #ffffff;
    border: none;
    padding: 8px 18px;
    font-size: 12.5px;
    font-weight: 600;
    display: inline-flex;
    align-items: center;
    gap: 6px;
    cursor: pointer;
    transition: all 0.2s ease;
  }

  .card__save-btn:hover:not(:disabled) { background: #d8633a; transform: translateY(-1px); }
  .card__save-btn:disabled { opacity: 0.7; cursor: not-allowed; }

  .card__cancel-btn {
    border-radius: 10px;
    background: transparent;
    color: var(--cancel-color);
    border: 1px solid var(--cancel-border);
    padding: 8px 16px;
    font-size: 12.5px;
    font-weight: 600;
    cursor: pointer;
    transition: all 0.2s ease;
  }

  .card__cancel-btn:hover {
    background: var(--cancel-hover-bg);
    color: var(--cancel-hover-color);
  }

  @keyframes spin { from { transform: rotate(0deg); } to { transform: rotate(360deg); } }
  .spin { animation: spin 1s linear infinite; }

  .card__icon-wrap { color: #e8734a; display: flex; align-items: center; justify-content: center; flex-shrink: 0; }

  .card__grid-text { display: flex; flex-direction: column; min-width: 0; flex: 1; }

  .card__grid-label {
    font-size: 12px;
    color: var(--submain-color);
    font-weight: 400;
    line-height: 1.3;
    transition: color 0.3s ease;
  }

  .card__grid-value {
    font-size: 14.5px;
    font-weight: 700;
    color: var(--main-color);
    margin-top: 2px;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
    transition: color 0.3s ease;
  }

  .card__footer {
    width: 100%;
    display: flex;
    flex-direction: column;
    gap: 12px;
    align-items: flex-start;
    margin-top: 4px;
  }

  @media (min-width: 640px) {
    .card__footer { flex-direction: row; justify-content: space-between; align-items: center; }
  }

  .card__footer-info { display: flex; flex-direction: column; }
  .card__footer-title {
    font-size: 14px;
    font-weight: 700;
    color: var(--main-color);
    transition: color 0.3s ease;
  }
  .card__footer-desc {
    font-size: 12px;
    color: var(--submain-color);
    margin-top: 2px;
    transition: color 0.3s ease;
  }

  .card__signout-btn {
    border-radius: 9999px;
    background: var(--signout-bg);
    color: var(--signout-color);
    border: 1px solid var(--signout-border);
    padding: 9px 24px;
    font-size: 13px;
    font-weight: 600;
    display: inline-flex;
    align-items: center;
    gap: 6px;
    cursor: pointer;
    transition: all 0.2s ease;
    flex-shrink: 0;
  }

  .card__signout-btn:hover {
    background: var(--signout-hover-bg);
    color: var(--signout-hover-color);
    transform: translateY(-1px);
  }
`;

export { Card };
export default Card;
