import React, { useState, useEffect, useCallback, useRef, useMemo } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import IframeContainer from "./IframeContainer";
import { parseDocPageUrl } from "../../utils/docPageUrl";
import { normalizePageUrl } from "../../utils/pageUrl";
import PinListSidebar from "./PinListSidebar";
import SidebarTabs, { isTabLocked } from "./SidebarTabs";
import LockedFeature from "../common/LockedFeature";
import ActivitySidebar from "./ActivitySidebar";
import VersionSidebar from "./VersionSidebar";
import InviteMemberModal from "./InviteMemberModal";
import ShareProjectModal from "./ShareProjectModal";
import NewPinCommentPopup from "./NewPinCommentPopup";
import NotificationBell from "../common/NotificationBell";
import MembersPresencePopover from "./MembersPresencePopover";
import { useAuth } from "../../hooks/useAuth";
import { useIframeMessages, PROXY_ORIGIN } from "../../hooks/useIframeMessages";
import {
  getPinsApi,
  updatePinApi,
  deletePinApi,
  uploadPinScreenshotApi,
} from "../../services/pinService";
import { useSocket } from "../../hooks/useSocket";
import { useLiveSync } from "../../hooks/useLiveSync";
import { toastError } from '../../utils/toast';
import { getClientEnvironment } from "../../utils/clientEnv";
import BrandMark from "../common/BrandMark";
import TaskBoard from "./TaskBoard";
import ReviewRail from "./ReviewRail";
import { Logo, Icon, Badge, Button } from "../kc";
import { getAvatarColor, AVATAR_COLORS } from "../../utils/avatarColors";

// PDF viewer (react-pdf + pdf.js) is only downloaded for document projects
const DocumentViewer = React.lazy(() => import("./DocumentViewer"));

function getInitials(name) {
  if (!name) return '??';
  const parts = name.trim().split(/\s+/);
  if (parts.length >= 2) return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
  return name.slice(0, 2).toUpperCase();
}

export default function ProjectView({ project, proxyToken, onProjectUpdate, initialPinId }) {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const { user, orgLocked } = useAuth();
  // This user's level on the project (server: utils/access.js)
  const canManageProject = project.access === 'manage';
  // After the feedback deadline only people who manage the project can still
  // pin and comment (the server answers 423 FEEDBACK_CLOSED to everyone else)
  const feedbackClosed = Boolean(project.review?.deadlineAt && new Date() > new Date(project.review.deadlineAt));
  const canComment = (project.access === 'comment' || project.access === 'manage') && !orgLocked && (!feedbackClosed || canManageProject);
  const limits = user?.orgLimits || {};
  const { workspaceName } = project;

  // Every pin of the project (all pages and devices), from one request. The
  // device's pins (sidebar) and the current page's pins (overlay) are derived
  // from it, as are the per-device counts.
  const [projectPins, setProjectPins] = useState([]);
  const [focusPin, setFocusPin] = useState(null);
  const [selectedPin, setSelectedPin] = useState(null);
  const [pinMode, setPinMode] = useState(false);
  // pinMode shows the pins; only people who can comment also get the comment
  // cursor and clicks that start a new pin. Picking a pin from the list turns
  // pinMode on for everyone (to show it), so view-only users and guests must
  // not get click capture from it.
  const capturingClicks = pinMode && canComment;
  const [showInvite, setShowInvite] = useState(false);
  const [showShare, setShowShare] = useState(false);
  const [pendingPinData, setPendingPinData] = useState(null);
  // Saved pins still waiting for their screenshot: clickId -> pinId
  const pinsAwaitingShotRef = useRef(new Map());
  const pendingPinRef = useRef(null);
  const [targetUrl, setTargetUrl] = useState(project.websiteUrl);
  // Go to a page now, also when targetUrl already names it (see IframeContainer)
  const [navigateTo, setNavigateTo] = useState(null);
  const [iframeLoading, setIframeLoading] = useState(true);
  const [viewportWidth, setViewportWidth] = useState(1440);
  const [deviceMode, setDeviceMode] = useState('desktop');
  // Open (unresolved) pins per device, derived from the project's pins, so
  // applying the same event twice (our own change echoed back by the socket)
  // can't drift them
  const devicePinCounts = useMemo(() => {
    const counts = { desktop: 0, tablet: 0, mobile: 0 };
    projectPins.forEach((p) => {
      const mode = p.deviceMode || 'desktop';
      if (p.status !== 'resolved' && counts[mode] !== undefined) counts[mode] += 1;
    });
    return counts;
  }, [projectPins]);
  const [currentDocPage, setCurrentDocPage] = useState(1);
  const [currentDocIndex, setCurrentDocIndex] = useState(0);
  const [sidebarTab, setSidebarTab] = useState('pins');
  const [selectedVersion, setSelectedVersion] = useState(null);
  const [viewLayout, setViewLayout] = useState('canvas'); // 'canvas' | 'board'
  // Phones show the page or the comments, switched by a bottom tab bar
  const [mobilePane, setMobilePane] = useState('page');
  const showCommentsOnPhone = () => { if (window.innerWidth < 768) setMobilePane('comments'); };
  const iframeState = useIframeMessages();
  const { onEvent, onlineUsers, lastSeenMap, resyncKey } = useSocket(project._id);
  // Live: a version created elsewhere tags the open pins: re-fetch them
  const [versionKey, setVersionKey] = useState(0);
  useLiveSync(['versions'], () => setVersionKey((k) => k + 1), { projectId: project._id });
  const initialPinHandled = useRef(false);

  const isDocumentProject = project.projectType === 'document';

  // Combine owner + members into a unique list for avatar display
  const allMembers = useMemo(() => {
    const seen = new Set();
    const list = [];
    const add = (u) => {
      if (u && u._id && !seen.has(u._id)) {
        seen.add(u._id);
        list.push(u);
      }
    };
    add(project.owner);
    (project.members || []).forEach(add);
    // Members of the project's workspace see it too (mentions, presence)
    (project.workspaceMembers || []).forEach(add);
    return list;
  }, [project.owner, project.members, project.workspaceMembers]);

  // Presence info for the header avatar hover cards
  const getMemberPresence = useCallback((member, idx) => {
    const ownerId = project.owner?._id || project.owner;
    return {
      member,
      isOnline: onlineUsers.has(member._id),
      lastSeen: lastSeenMap[member._id] || member.lastSeen,
      role: member._id === ownerId ? 'owner' : member.role,
      isYou: member._id === (user?.id || user?._id),
      color: getAvatarColor(member._id, idx),
      initials: getInitials(member.name || member.email),
    };
  }, [onlineUsers, lastSeenMap, project.owner, user?.id, user?._id]);

  const memberPresence = useMemo(() => allMembers.map((m, idx) => getMemberPresence(m, idx)), [allMembers, getMemberPresence]);

  // Project-scoped proxy token (never the session token: the proxied site can read this URL)
  const token = encodeURIComponent(proxyToken || '');
  const proxyUrl = !isDocumentProject ? `${process.env.REACT_APP_BASE_URL || 'http://localhost:5000/api'}/proxy?url=${encodeURIComponent(targetUrl)}&projectId=${project._id}&token=${token}` : null;

  const currentDoc = isDocumentProject ? (project.documents?.[currentDocIndex] || project.documents?.[0]) : null;
  const currentPageUrl = isDocumentProject
    ? `doc:${currentDoc?.filename}:page:${currentDocPage}`
    : normalizePageUrl(iframeState.currentPageUrl || project.websiteUrl);

  // The device's pins (sidebar, board) and the current page's pins (overlay),
  // in the server's order, as GET /pins?deviceMode=&pageUrl= returned them
  const allPins = useMemo(
    () => projectPins.filter((p) => (p.deviceMode || 'desktop') === deviceMode),
    [projectPins, deviceMode]
  );
  const pins = useMemo(() => {
    const canonical = normalizePageUrl(currentPageUrl);
    // Normalize the stored URL too: pins saved before URLs were normalized (or
    // restored from an older backup) keep a trailing slash, #hash or tracking query
    return allPins.filter((p) => p.pageUrl === currentPageUrl || normalizePageUrl(p.pageUrl) === canonical);
  }, [allPins, currentPageUrl]);

  const reloadPins = useCallback(async () => {
    try {
      const res = await getPinsApi(project._id);
      setProjectPins(res.data.pins);
    } catch (err) {
      toastError(err, 'Could not load comments.');
    }
  }, [project._id]);

  // Viewing one review round (Versions tab): only that version's pins
  const inVersion = useCallback(
    (list) => (selectedVersion ? list.filter((p) => String(p.version?._id || p.version || '') === selectedVersion._id) : list),
    [selectedVersion]
  );
  const shownPins = useMemo(() => inVersion(pins), [inVersion, pins]);
  const shownAllPins = useMemo(() => inVersion(allPins), [inVersion, allPins]);

  // New pins have no version yet: commenting shows the current round again
  useEffect(() => {
    if (pinMode) setSelectedVersion(null);
  }, [pinMode]);

  // Fetch the project's pins once (one request covers every page and device),
  // and again after a socket reconnect, to pick up pins created while disconnected
  useEffect(() => {
    const controller = new AbortController();
    getPinsApi(project._id, undefined, controller.signal)
      .then((res) => setProjectPins(res.data.pins))
      .catch((err) => {
        toastError(err, 'Could not load comments.');
      });
    return () => controller.abort();
  }, [project._id, resyncKey, versionKey]);

  // Handle clicks from iframe — store click data for pending pin (don't create yet)
  useEffect(() => {
    // Someone who can't comment never starts a pin: drop their clicks
    if (iframeState.lastClick && !canComment) {
      iframeState.clearLastClick();
      return;
    }
    if (iframeState.lastClick && capturingClicks && !pendingPinData) {
      const { clickId, xPercent, yPercent, viewportXPercent, viewportYPercent, selector, elementOffsetX, elementOffsetY, documentWidth, documentHeight, context: iframeContext } = iframeState.lastClick;
      const env = getClientEnvironment();
      const combinedContext = {
        ...env,
        ...(iframeContext || {}),
        screen: env.screen,
      };
      setPendingPinData({
        clickId,
        xPercent,
        yPercent,
        viewportXPercent,
        viewportYPercent,
        pageUrl: currentPageUrl,
        selector,
        elementOffsetX,
        elementOffsetY,
        documentWidth,
        documentHeight,
        deviceMode,
        context: combinedContext,
      });
      iframeState.clearLastClick();
    }
  }, [iframeState.lastClick, iframeState.clearLastClick, capturingClicks, canComment, pendingPinData, currentPageUrl, deviceMode]);

  useEffect(() => { pendingPinRef.current = pendingPinData; }, [pendingPinData]);

  const uploadScreenshot = useCallback(async (pinId, dataUrl) => {
    try {
      const blob = await (await fetch(dataUrl)).blob();
      const formData = new FormData();
      formData.append('screenshot', blob, 'screenshot.jpg');
      const res = await uploadPinScreenshotApi(project._id, pinId, formData);
      if (res?.data?.pin?.screenshot) {
        setSelectedPin((prev) => (prev && prev._id === pinId ? { ...prev, screenshot: res.data.pin.screenshot } : prev));
      }
      reloadPins();
    } catch (err) {
      console.warn('Screenshot upload failed:', err);
    }
  }, [project._id, reloadPins]);
  const uploadScreenshotRef = useRef(uploadScreenshot);
  uploadScreenshotRef.current = uploadScreenshot;

  // Screenshots arrive after the click (capture is async) and are routed by
  // the click they belong to: to its saved pin (posting never waits for the
  // capture), else to the open popup for that click. Others are dropped, so a
  // late screenshot never lands on a different pin.
  useEffect(() => iframeState.onScreenshot(({ clickId, screenshot }) => {
    const awaiting = pinsAwaitingShotRef.current;
    if (clickId && awaiting.has(clickId)) {
      const pinId = awaiting.get(clickId);
      awaiting.delete(clickId);
      if (screenshot) uploadScreenshotRef.current(pinId, screenshot);
      return;
    }
    const pending = pendingPinRef.current;
    // Frames without click ids (older injected script) attach to the open popup
    if (pending && !pending.screenshot && (!clickId || !pending.clickId || pending.clickId === clickId)) {
      setPendingPinData((prev) => (prev && prev.clickId === pending.clickId
        ? { ...prev, screenshot, captureFailed: !screenshot }
        : prev));
    }
  }), [iframeState.onScreenshot]);

  // The popup saved the pin: upload its screenshot now, or when it arrives
  const handlePinSaved = useCallback((pinId, sentScreenshot) => {
    const pending = pendingPinRef.current;
    if (!pending || sentScreenshot) return;
    if (pending.screenshot) uploadScreenshot(pinId, pending.screenshot);
    else if (pending.clickId && !pending.captureFailed) pinsAwaitingShotRef.current.set(pending.clickId, pinId);
  }, [uploadScreenshot]);

  const DEVICE_WIDTHS = { desktop: 1440, tablet: 768, mobile: 375 };

  const handleDeviceChange = useCallback((mode) => {
    setDeviceMode(mode);
    setViewportWidth(DEVICE_WIDTHS[mode]);
  }, []);

  const handlePinNavigate = useCallback((pin) => {
    if (!pin) return;
    if (!pinMode) setPinMode(true);
    if (sidebarTab !== 'pins') setSidebarTab('pins');

    const pinId = pin._id || pin;
    const fullPin = (typeof pin === 'object' && pin.xPercent != null)
      ? pin
      : (allPins.find((p) => p._id === pinId) || pins.find((p) => p._id === pinId) || pin);

    setSelectedPin(fullPin);
    // Ask the page to scroll to the pin (new object each time, so the same pin can be located again)
    setFocusPin({ id: pinId, at: Date.now() });

    // Update URL with pin ID routing query parameter
    setSearchParams((prev) => {
      const next = new URLSearchParams(prev);
      if (next.get('pin') !== pinId) {
        next.set('pin', pinId);
        return next;
      }
      return prev;
    }, { replace: true });

    if (isDocumentProject) {
      const parsed = parseDocPageUrl(fullPin.pageUrl);
      if (parsed) {
        const docIdx = project.documents?.findIndex((d) => d.filename === parsed.filename);
        if (docIdx >= 0 && docIdx !== currentDocIndex) setCurrentDocIndex(docIdx);
        if (parsed.page !== currentDocPage) setCurrentDocPage(parsed.page);
      }
    } else {
      if (fullPin.deviceMode && fullPin.deviceMode !== deviceMode) {
        handleDeviceChange(fullPin.deviceMode);
      }
      if (fullPin.pageUrl) {
        // The page shown can differ from targetUrl: people also browse by the site's own links
        const pinPage = normalizePageUrl(fullPin.pageUrl);
        const shown = normalizePageUrl((iframeState.ready && iframeState.currentPageUrl) || targetUrl);
        if (pinPage !== shown) {
          if (pinPage !== normalizePageUrl(targetUrl)) setTargetUrl(fullPin.pageUrl);
          else setNavigateTo({ url: fullPin.pageUrl, at: Date.now() });
        }
      }
    }
  }, [pinMode, sidebarTab, isDocumentProject, project.documents, currentDocIndex, currentDocPage, deviceMode, targetUrl, iframeState.ready, iframeState.currentPageUrl, setSearchParams, handleDeviceChange, allPins, pins]);

  const handleClosePin = useCallback(() => {
    setSelectedPin(null);
    setSearchParams((prev) => {
      const next = new URLSearchParams(prev);
      next.delete('pin');
      next.delete('comment');
      return next;
    }, { replace: true });
  }, [setSearchParams]);

  // Listen for pin clicks from iframe
  useEffect(() => {
    const handler = (event) => {
      // Only the review iframe (served by the API's website proxy)
      if (PROXY_ORIGIN && event.origin !== PROXY_ORIGIN) return;
      const data = event.data;
      if (data?.type === "MARKUP_PIN_CLICK") {
        const pin = pins.find((p) => p._id === data.pinId) || allPins.find((p) => p._id === data.pinId);
        if (pin) {
          setPendingPinData(null);
          handlePinNavigate(pin);
          showCommentsOnPhone();
        }
      }
    };
    window.addEventListener("message", handler);
    return () => window.removeEventListener("message", handler);
  }, [pins, allPins, handlePinNavigate]);

  const handleDeletePin = async (pinId) => {
    try {
      await deletePinApi(project._id, pinId);
      handleClosePin();
      await reloadPins();
    } catch (err) {
      toastError(err, 'Could not delete the pin.');
    }
  };

  const handlePinUpdate = async (pinId, patchData) => {
    try {
      const res = await updatePinApi(project._id, pinId, patchData);
      const updated = res.data?.pin;
      await reloadPins();
      if (selectedPin?._id === pinId) {
        setSelectedPin((prev) => ({ ...prev, ...(updated || patchData) }));
      }
      return updated;
    } catch (err) {
      toastError(err, 'Could not update pin.');
      throw err;
    }
  };

  const handleStatusChange = async (pinId, newStatus) => {
    return handlePinUpdate(pinId, { status: newStatus });
  };

  // Show loader when iframe starts navigating
  useEffect(() => {
    if (iframeState.navigating) {
      setIframeLoading(true);
    }
  }, [iframeState.navigating]);

  // Reset loading when iframe signals ready
  useEffect(() => {
    if (iframeState.ready) {
      setIframeLoading(false);
    }
  }, [iframeState.ready]);

  // The site could not be loaded (firewall / unreachable): no commenting on the error page
  const siteBlocked = !isDocumentProject && iframeState.blocked;
  useEffect(() => {
    if (siteBlocked) setPinMode(false);
  }, [siteBlocked]);

  // Fallback: also clear spinner when iframe's native load event fires
  const handleIframeLoad = useCallback(() => {
    setTimeout(() => setIframeLoading(false), 500);
  }, []);

  // --- Socket.IO real-time event listeners ---

  // Pin created by another member
  useEffect(() => {
    return onEvent('pin:created', (data) => {
      setProjectPins((prev) => {
        if (prev.some((p) => p._id === data.pin._id)) return prev;
        return [data.pin, ...prev];
      });
    });
  }, [onEvent]);

  // A deadline set, changed or removed by someone else applies right away
  // (latest project/callback read through a ref so the listener is set once)
  const reviewSyncRef = useRef({ project, onProjectUpdate });
  reviewSyncRef.current = { project, onProjectUpdate };
  useEffect(() => {
    return onEvent('project:review_updated', (data) => {
      const { project: current, onProjectUpdate: update } = reviewSyncRef.current;
      if (data && 'review' in data && update) update({ ...current, review: data.review });
    });
  }, [onEvent]);

  // Pin updated (status change)
  useEffect(() => {
    return onEvent('pin:updated', (data) => {
      const updater = (prev) =>
        prev.map((p) => (p._id === data.pin._id ? { ...p, ...data.pin } : p));
      setProjectPins(updater);
      setSelectedPin((prev) =>
        prev && prev._id === data.pin._id ? { ...prev, ...data.pin } : prev
      );
    });
  }, [onEvent]);

  // Pin deleted
  useEffect(() => {
    return onEvent('pin:deleted', (data) => {
      setProjectPins((prev) => prev.filter((p) => p._id !== data.pinId));
      setSelectedPin((prev) => (prev && prev._id === data.pinId ? null : prev));
    });
  }, [onEvent]);

  // Comment created — update counts in pin lists
  useEffect(() => {
    return onEvent('comment:created', (data) => {
      const updater = (prev) =>
        prev.map((p) => {
          if (p._id !== data.pinId) return p;
          return {
            ...p,
            commentsCount: (p.commentsCount || 0) + 1,
            // A pin made by someone else arrives before its first comment, so fill it in here
            firstComment: p.firstComment || {
              body: data.comment.body,
              author: data.comment.author,
              createdAt: data.comment.createdAt,
            },
            latestComment: {
              body: data.comment.body,
              author: data.comment.author,
              createdAt: data.comment.createdAt,
            },
          };
        });
      setProjectPins(updater);
    });
  }, [onEvent]);

  // Comment deleted — decrement count
  useEffect(() => {
    return onEvent('comment:deleted', (data) => {
      const updater = (prev) =>
        prev.map((p) => {
          if (p._id !== data.pinId) return p;
          return { ...p, commentsCount: Math.max(0, (p.commentsCount || 1) - 1) };
        });
      setProjectPins(updater);
    });
  }, [onEvent]);

  // --- Deep-link from email or URL query param on initial load: navigate to pin ---
  useEffect(() => {
    const urlPinId = searchParams.get('pin') || searchParams.get('comment') || initialPinId;
    if (!urlPinId || initialPinHandled.current) return;

    // projectPins holds every page's and device's pins: no extra request
    const targetPin = projectPins.find((p) => p._id === urlPinId);
    if (targetPin) {
      initialPinHandled.current = true;
      handlePinNavigate(targetPin);
    }
  }, [searchParams, initialPinId, projectPins, handlePinNavigate]);

  const handleDocumentClick = useCallback((clickData) => {
    if (pendingPinData) return;
    const env = getClientEnvironment();
    setPendingPinData({
      ...clickData,
      context: {
        ...env,
        ...(clickData.context || {}),
      },
    });
  }, [pendingPinData]);

  const handleDocScreenshot = useCallback((screenshot) => {
    setPendingPinData((prev) => prev ? { ...prev, screenshot } : prev);
  }, []);

  const deviceButtons = (
    <div className="kr-device-seg" role="group" aria-label="Device viewport">
      {/* Desktop */}
      <button
        type="button"
        onClick={() => handleDeviceChange('desktop')}
        className={`kr-device-btn ${deviceMode === 'desktop' ? 'active' : ''}`}
        title="Desktop (1440px)"
        aria-label="Desktop"
      >
        <Icon name="monitor" size={15} />
        {devicePinCounts.desktop > 0 && deviceMode !== 'desktop' && (
          <span className="dot" />
        )}
      </button>
      {/* Tablet */}
      <button
        type="button"
        onClick={() => handleDeviceChange('tablet')}
        className={`kr-device-btn ${deviceMode === 'tablet' ? 'active' : ''}`}
        title="Tablet (768px)"
        aria-label="Tablet"
      >
        <Icon name="tablet" size={15} />
        {devicePinCounts.tablet > 0 && deviceMode !== 'tablet' && (
          <span className="dot" />
        )}
      </button>
      {/* Mobile */}
      <button
        type="button"
        onClick={() => handleDeviceChange('mobile')}
        className={`kr-device-btn ${deviceMode === 'mobile' ? 'active' : ''}`}
        title="Mobile (375px)"
        aria-label="Mobile"
      >
        <Icon name="phone" size={15} />
        {devicePinCounts.mobile > 0 && deviceMode !== 'mobile' && (
          <span className="dot" />
        )}
      </button>
    </div>
  );

  const modeToggle = canComment ? (
    <div className="kr-mode-seg" role="group" aria-label="Review mode">
      <div
        className={`kr-mode-indicator ${pinMode ? 'is-comment' : 'is-view'}`}
        aria-hidden="true"
      />
      <button
        type="button"
        onClick={() => setPinMode(false)}
        aria-pressed={!pinMode}
        className={`kr-mode-btn view-btn ${!pinMode ? 'active' : ''}`}
        title="View mode: click links and browse the live site"
      >
        <Icon name="eye" size={14} />
        <span>View</span>
      </button>
      <button
        type="button"
        onClick={() => setPinMode(true)}
        aria-pressed={pinMode}
        className={`kr-mode-btn comment-btn ${pinMode ? 'active active-comment' : ''}`}
        title="Comment mode: click anywhere on the page to drop a pin"
      >
        <Icon name="chat" size={14} />
        <span>Comment</span>
      </button>
    </div>
  ) : null;

  return (
    <div className="kc kr flex-row h-screen h-dvh overflow-hidden bg-white">
      {/* 60px Dark Left Rail */}
      <ReviewRail
        active={viewLayout}
        onNavigate={(target) => {
          if (target === 'projects') navigate('/dashboard');
          else if (target === 'canvas') setViewLayout('canvas');
          else if (target === 'board') setViewLayout('board');
        }}
        projectId={project?._id}
        user={user}
        onSelectPin={handlePinNavigate}
      />

      {/* Left Feedback Panel / Sidebar */}
      <div className={`${mobilePane === 'comments' ? 'flex' : 'hidden'} md:flex w-full md:w-auto flex-1 md:flex-none md:h-full min-h-0`}>
        {sidebarTab === 'pins' ? (
          <PinListSidebar
            readOnly={!canComment}
            canManage={canManageProject}
            pins={shownAllPins}
            selectedPinId={selectedPin?._id}
            selectedPin={selectedPin}
            onPinClick={handlePinNavigate}
            onClosePin={handleClosePin}
            onDeletePin={handleDeletePin}
            onNavigatePin={handlePinNavigate}
            onStatusChange={handleStatusChange}
            onPinUpdate={handlePinUpdate}
            onCommentAdded={reloadPins}
            onEvent={onEvent}
            resyncKey={resyncKey}
            members={allMembers}
            projectId={project._id}
            sidebarTab={sidebarTab}
            onTabChange={setSidebarTab}
          />
        ) : (
          <div className="kr-panel h-full overflow-hidden">
            <SidebarTabs active={sidebarTab} onChange={setSidebarTab} />
            {sidebarTab === 'activity' && (isTabLocked('activity', limits) ? (
              <LockedFeature
                title="Activity log"
                plan="Starter"
                description="See who added, resolved, and changed feedback in this project, and when."
              />
            ) : <ActivitySidebar projectId={project._id} />)}
            {sidebarTab === 'versions' && isTabLocked('versions', limits) && (
              <LockedFeature
                title="Version history"
                plan="Pro"
                description="Save a version at the end of each review round and look back at the feedback from any round."
              />
            )}
            {sidebarTab === 'versions' && !isTabLocked('versions', limits) && (
              <VersionSidebar
                projectId={project._id}
                selectedVersionId={selectedVersion?._id}
                onVersionSelect={setSelectedVersion}
              />
            )}
          </div>
        )}
      </div>

      {/* Right Column: kr-main (ReviewTopBar + kr-stage) */}
      <div className={`${mobilePane === 'page' ? 'flex' : 'max-md:!hidden md:flex'} kr-main flex-1 min-w-0 flex-col md:h-full min-h-0 relative`}>
        {/* Review Top Bar */}
        <header className="kr-top relative shrink-0">
          {/* Left: Workspace / Project + Status + URL */}
          <div className="grp">
            {workspaceName && <span className="ws">{workspaceName} <span className="sep">/</span></span>}
            <span className="name truncate max-w-[200px]" title={project.name}>{project.name}</span>
            {project.projectStatus === 'approved' && <Badge status="approved" />}
            {project.projectStatus === 'in_review' && <Badge status="review" />}
            {project.projectStatus === 'changes_requested' && <Badge status="changes" />}
            {isDocumentProject ? (
              <span className="kr-url hidden xl:inline-flex" title={currentDoc?.originalName}>
                <Icon name="doc" size={14} />
                <span className="truncate">{`${currentDoc?.originalName} — Page ${currentDocPage}`}</span>
              </span>
            ) : (
              <a
                href={currentPageUrl?.startsWith('http://') || currentPageUrl?.startsWith('https://') ? currentPageUrl : `https://${currentPageUrl}`}
                target="_blank"
                rel="noopener noreferrer"
                className="kr-url kr-url-link hidden xl:inline-flex items-center gap-1.5 group cursor-pointer"
                title={`Open ${currentPageUrl} in next tab`}
              >
                <Icon name="globe" size={14} className="text-slate-500 group-hover:text-blue-600 transition-colors" />
                <span className="truncate max-w-[200px]">{currentPageUrl}</span>
                <svg className="w-3.5 h-3.5 opacity-60 group-hover:opacity-100 group-hover:text-blue-600 transition-all shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M10 6H6a2 2 0 00-2 2v10a2 2 0 002 2h10a2 2 0 002-2v-4M14 4h6m0 0v6m0-6L10 14" />
                </svg>
              </a>
            )}
          </div>

          <span className="sp" style={{ flex: 1 }} />

          {/* Center: Device Switcher */}
          {!isDocumentProject ? (
            <div className="hidden md:inline-flex">
              {deviceButtons}
            </div>
          ) : (
            <div className="hidden lg:flex items-center gap-1.5 text-[12px] text-slate-600 bg-slate-100 px-3 py-1 rounded-lg border border-slate-200">
              <Icon name="doc" size={14} className="text-slate-500" />
              Document
            </div>
          )}

          <span className="sp" style={{ flex: 1 }} />

          {/* Right: Mode Toggle + Members Presence + Share + Invite */}
          <div className="flex shrink-0 items-center gap-2 md:gap-3">
            {/* View / Comment mode toggle */}
            <div className="hidden md:block">{modeToggle}</div>

            {/* Member avatars */}
            <MembersPresencePopover entries={memberPresence}>
              <div tabIndex={0} className="hidden lg:flex items-center -space-x-1.5 cursor-pointer rounded-full outline-none focus-visible:ring-2 focus-visible:ring-blue-500">
                {memberPresence.slice(0, 5).map((p) => (
                  <div key={p.member._id} className="relative transition-transform hover:-translate-y-0.5 hover:z-10">
                    <div className={`w-7 h-7 rounded-full ${p.color.bg} ${p.color.text} flex items-center justify-center text-[11px] font-semibold border-2 border-white shadow-xs`}>
                      {p.initials}
                    </div>
                    <span className={`absolute bottom-0 right-0 w-2 h-2 rounded-full border border-white ${
                      p.isOnline ? 'bg-emerald-500' : 'bg-slate-300'
                    }`} />
                  </div>
                ))}
                {memberPresence.length > 5 && (
                  <div className="w-7 h-7 rounded-full bg-slate-100 text-slate-600 flex items-center justify-center text-[11px] font-semibold border-2 border-white">
                    +{memberPresence.length - 5}
                  </div>
                )}
              </div>
            </MembersPresencePopover>

            {canManageProject && (
              <Button
                variant="secondary"
                icon="share"
                onClick={() => setShowShare(true)}
                title="Share with guests"
              >
                <span className="hidden lg:inline">Share</span>
              </Button>
            )}

            {canManageProject && (
              <Button
                variant="primary"
                icon="userplus"
                onClick={() => setShowInvite(true)}
                title="Invite people"
              >
                <span className="hidden lg:inline">Invite</span>
              </Button>
            )}

            <NotificationBell
              variant="detailed"
              projectId={project?._id}
              onSelectPin={handlePinNavigate}
            />
          </div>
        </header>

        {/* Phones: device size and mode under the toolbar */}
        {(!isDocumentProject || canComment) && (
          <div className="md:hidden flex items-center justify-between gap-3 border-b border-slate-200 bg-white px-4 py-2 shrink-0">
            {!isDocumentProject ? deviceButtons : <span />}
            {modeToggle}
          </div>
        )}

        {feedbackClosed && (
          <div role="status" className="bg-amber-50 border-b border-amber-200 px-4 py-2.5 text-caption text-amber-900 flex items-center justify-between gap-3 shrink-0">
            <span>
              <strong>Feedback closed:</strong> {project.review?.deadlineMessage || `Feedback has closed for this review round (${new Date(project.review.deadlineAt).toLocaleDateString()}).`}
            </span>
            <span className="font-semibold text-amber-800 bg-amber-100 px-2 py-0.5 rounded text-caption shrink-0">
              {canManageProject ? 'You can still reply' : 'Read-only'}
            </span>
          </div>
        )}

        {/* Content / Stage area */}
        <div className="kr-stage flex-1 min-w-0 relative">
          {viewLayout === 'board' && !limits.hasTaskWorkflow ? (
            <LockedFeature
              className="h-full"
              title="Board"
              plan="Starter"
              description="See this project's feedback as a board and move each pin through your team's steps."
            />
          ) : viewLayout === 'board' ? (
            <TaskBoard
              projectId={project?._id}
              project={project}
              pins={shownAllPins}
              members={allMembers}
              selectedPinId={selectedPin?._id}
              onPinClick={(pin) => {
                setPendingPinData(null);
                // Open the pin where it was left: switch to the canvas, then go to its page
                setViewLayout('canvas');
                handlePinNavigate(pin);
                showCommentsOnPhone();
              }}
              onPinUpdate={handlePinUpdate}
              canEdit={canComment}
              readOnly={!canComment}
              onSwitchToCanvas={() => setViewLayout('canvas')}
            />
          ) : isDocumentProject ? (
            <React.Suspense fallback={<div className="flex items-center justify-center h-full"><div className="w-10 h-10 border-[3px] border-gray-200 border-t-blue-500 rounded-full animate-spin"></div></div>}>
            <DocumentViewer
              documents={project.documents}
              currentDocIndex={currentDocIndex}
              currentPage={currentDocPage}
              onPageChange={setCurrentDocPage}
              onDocIndexChange={setCurrentDocIndex}
              hidePins={!pinMode}
              pinMode={capturingClicks}
              pins={shownPins}
              selectedPinId={selectedPin?._id}
              onDocumentClick={handleDocumentClick}
              onPinClick={(pin) => { setPendingPinData(null); setSelectedPin(pin); showCommentsOnPhone(); }}
              onScreenshot={handleDocScreenshot}
              viewportWidth={viewportWidth}
            />
            </React.Suspense>
          ) : (
            <IframeContainer
              key={(() => { try { return new URL(targetUrl).origin; } catch { return targetUrl; } })()}
              proxyUrl={proxyUrl}
              targetUrl={targetUrl}
              navigateTo={navigateTo}
              hidePins={!pinMode}
              pinMode={capturingClicks}
              pins={shownPins}
              selectedPinId={selectedPin?._id}
              focusPin={focusPin}
              loading={iframeLoading}
              onLoad={handleIframeLoad}
              viewportWidth={viewportWidth}
            />
          )}
          {selectedVersion && (
            <div className="absolute left-1/2 top-3 z-20 flex -translate-x-1/2 items-center gap-3 rounded-full border border-gray-200 bg-white py-1.5 pl-4 pr-1.5 text-body-sm shadow-md">
              <span className="text-gray-600">
                Showing <span className="font-medium text-gray-900">{selectedVersion.name}</span> ({shownAllPins.length} {shownAllPins.length === 1 ? 'pin' : 'pins'})
              </span>
              <button
                type="button"
                onClick={() => setSelectedVersion(null)}
                className="rounded-full bg-gray-100 px-3 py-1 text-caption font-medium text-gray-700 hover:bg-gray-200"
              >
                Show all
              </button>
            </div>
          )}
          {siteBlocked && (
            <div className="absolute inset-0 z-30 flex items-center justify-center bg-gray-50/95 p-6">
              <div className="w-full max-w-md rounded-2xl border border-gray-200 bg-white p-6 text-center shadow-lg">
                <div className="mx-auto mb-4 flex h-11 w-11 items-center justify-center rounded-full bg-amber-50">
                  <svg className="h-5 w-5 text-amber-600" fill="none" stroke="currentColor" strokeWidth={2} viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" d="M12 9v4m0 4h.01M10.29 3.86L1.82 18a2 2 0 001.71 3h16.94a2 2 0 001.71-3L13.71 3.86a2 2 0 00-3.42 0z" />
                  </svg>
                </div>
                <h3 className="text-body font-semibold text-gray-900">
                  {{ blocked: 'This site blocks review tools', left: 'This link leaves the website' }[iframeState.blocked.kind] || "This site couldn't be reached"}
                </h3>
                <p className="mt-2 text-body-sm text-gray-600">
                  {iframeState.blocked.kind === 'blocked'
                    ? `${iframeState.blocked.domain || 'The site'} uses firewall protection that stops it from loading here. You can still collect feedback on screenshots or a PDF of the pages.`
                    : iframeState.blocked.kind === 'left'
                    ? `The website tried to open ${iframeState.blocked.domain || 'another site'}, which can't be shown in the review. Go back to continue, or open that site in a new tab.`
                    : `${iframeState.blocked.domain || 'The site'} didn't respond. Check the address, or try again in a moment.`}
                </p>
                <div className="mt-5 flex flex-col gap-2 sm:flex-row sm:justify-center">
                  {iframeState.blocked.kind === 'left' ? (
                    <button
                      type="button"
                      onClick={iframeState.clearBlocked}
                      className="rounded-lg bg-blue-600 px-4 py-2 text-label text-white hover:bg-blue-700"
                    >
                      Go back
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => window.location.reload()}
                      className="rounded-lg border border-gray-300 px-4 py-2 text-label text-gray-700 hover:bg-gray-50"
                    >
                      Try again
                    </button>
                  )}
                  <a
                    href={iframeState.blocked.kind === 'left' ? `https://${iframeState.blocked.domain}` : targetUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="rounded-lg border border-gray-300 px-4 py-2 text-label text-gray-700 hover:bg-gray-50"
                  >
                    Open the site
                  </a>
                  {canManageProject && iframeState.blocked.kind !== 'left' && (
                    <button
                      type="button"
                      onClick={() => navigate('/dashboard?create=document')}
                      className="rounded-lg bg-blue-600 px-4 py-2 text-label text-white hover:bg-blue-700"
                    >
                      Upload screenshots or a PDF
                    </button>
                  )}
                </div>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Phones: switch between the page and the comments */}
      <nav className="md:hidden grid grid-cols-2 border-t border-gray-200 bg-white shrink-0" aria-label="View">
        {[['page', 'Page'], ['comments', `Comments (${shownAllPins.filter((p) => p.status !== 'resolved').length})`]].map(([id, label]) => (
          <button
            key={id}
            type="button"
            onClick={() => setMobilePane(id)}
            aria-pressed={mobilePane === id}
            className={`py-3 !text-center text-label ${mobilePane === id ? 'text-blue-600' : 'text-gray-500'}`}
          >
            {label}
          </button>
        ))}
      </nav>

      {/* New pin comment popup — pin is created only when comment is submitted */}
      {pendingPinData && (
        <NewPinCommentPopup
          pinData={pendingPinData}
          projectId={project._id}
          members={allMembers}
          onClose={() => { setPendingPinData(null); if (!isDocumentProject) iframeState.clearScreenshot(); }}
          onPinSaved={handlePinSaved}
          onPinCreated={() => { reloadPins(); setPendingPinData(null); }}
        />
      )}

      {/* Share modal */}
      <ShareProjectModal
        isOpen={showShare}
        onClose={() => setShowShare(false)}
        project={project}
        onProjectUpdate={onProjectUpdate}
      />

      {/* Invite modal */}
      <InviteMemberModal
        isOpen={showInvite}
        onClose={() => setShowInvite(false)}
        projectId={project._id}
        project={project}
        onInvited={(updated) => {
          onProjectUpdate(updated);
          setShowInvite(false);
        }}
        onProjectUpdate={onProjectUpdate}
      />

    </div>
  );
}
