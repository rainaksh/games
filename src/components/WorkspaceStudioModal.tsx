import React, { useEffect, useState } from 'react';
import {
  Calendar,
  CheckCircle2,
  ClipboardList,
  ExternalLink,
  FileSpreadsheet,
  FileText,
  FolderOpen,
  GraduationCap,
  HardDrive,
  ListTodo,
  LogOut,
  Mail,
  MessageSquare,
  Plus,
  Presentation,
  RefreshCw,
  Send,
  ShieldAlert,
  StickyNote,
  Trash2,
  UploadCloud,
  Users,
  Video,
  X,
} from 'lucide-react';
import firebaseConfig from '../../firebase-applet-config.json';
import { PlayerProfile } from '../types/ioisplay';
import {
  appendToSpreadsheet,
  CalendarEventSummary,
  ClassroomCourseSummary,
  ClassroomCourseWorkSummary,
  clearWorkspaceToken,
  connectGoogleWorkspace,
  createCalendarEvent,
  createGoogleContact,
  createGoogleMeetSpace,
  createGoogleTask,
  createOrUpdateDriveBackupFile,
  createRgsFeedbackForm,
  createRgsPortfolioDoc,
  createRgsPresentation,
  createRgsStatsSpreadsheet,
  deleteCalendarEvent,
  deleteDriveFile,
  deleteGoogleContact,
  deleteGoogleTask,
  DriveFileSummary,
  getWorkspaceAccountEmail,
  getWorkspaceToken,
  GmailMessageSummary,
  GoogleChatSpaceSummary,
  GoogleContactSummary,
  GoogleFormSummary,
  GoogleTaskItem,
  GoogleTaskListSummary,
  listCalendarEvents,
  listClassroomCourses,
  listClassroomCourseWork,
  listDriveFiles,
  listGmailMessages,
  listGoogleChatSpaces,
  listGoogleContacts,
  listGoogleTaskLists,
  listGoogleTasks,
  MeetSpaceSummary,
  openGooglePicker,
  PresentationSummary,
  readGoogleDocSummary,
  readGoogleFormSummary,
  readPresentationSummary,
  readSpreadsheetMetadataAndValues,
  sendGmailMessage,
  sendGoogleChatMessage,
  SheetMetadataAndRows,
  toggleGoogleTaskStatus,
  trashGmailMessage,
} from '../services/googleWorkspaceService';
import { audioFx } from '../utils/audioFx';

interface WorkspaceStudioModalProps {
  open: boolean;
  player: PlayerProfile;
  onClose: () => void;
}

type WorkspaceTab =
  | 'drive'
  | 'sheets'
  | 'docs'
  | 'slides'
  | 'gmail'
  | 'calendar'
  | 'tasks'
  | 'meet'
  | 'forms'
  | 'contacts'
  | 'classroom'
  | 'chat'
  | 'keep';

interface PendingConfirmAction {
  title: string;
  description: string;
  confirmLabel: string;
  tone: 'primary' | 'danger';
  run: () => Promise<void>;
}

export const WorkspaceStudioModal: React.FC<WorkspaceStudioModalProps> = ({
  open,
  player,
  onClose,
}) => {
  const [tab, setTab] = useState<WorkspaceTab>('drive');
  const [connected, setConnected] = useState<boolean>(Boolean(getWorkspaceToken()));
  const [accountEmail, setAccountEmail] = useState<string | null>(getWorkspaceAccountEmail());
  const [loading, setLoading] = useState(false);
  const [statusMsg, setStatusMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [pendingConfirm, setPendingConfirm] = useState<PendingConfirmAction | null>(null);

  // Drive State
  const [driveFiles, setDriveFiles] = useState<DriveFileSummary[]>([]);
  const [pickedFile, setPickedFile] = useState<{
    id: string;
    name: string;
    mimeType: string;
    url?: string;
  } | null>(null);

  // Sheets State
  const [sheetIdInput, setSheetIdInput] = useState('');
  const [loadedSheet, setLoadedSheet] = useState<SheetMetadataAndRows | null>(null);
  const [newSheetTitle, setNewSheetTitle] = useState(
    `RGS Stats - ${player.displayName} (${player.playerCode})`
  );

  // Docs State
  const [docIdInput, setDocIdInput] = useState('');
  const [loadedDoc, setLoadedDoc] = useState<{
    documentId: string;
    title: string;
    previewText: string;
  } | null>(null);
  const [newDocTitle, setNewDocTitle] = useState(
    `RGS Gamer Card & Bio - ${player.displayName}`
  );

  // Slides State
  const [slideIdInput, setSlideIdInput] = useState('');
  const [newSlideTitle, setNewSlideTitle] = useState(`RGS Squad Showcase - ${player.displayName}`);
  const [loadedSlide, setLoadedSlide] = useState<PresentationSummary | null>(null);

  // Tasks State
  const [taskLists, setTaskLists] = useState<GoogleTaskListSummary[]>([]);
  const [selectedTaskListId, setSelectedTaskListId] = useState('@default');
  const [tasks, setTasks] = useState<GoogleTaskItem[]>([]);
  const [newTaskTitle, setNewTaskTitle] = useState('');
  const [newTaskNotes, setNewTaskNotes] = useState('');

  // Meet State
  const [meetSpaces, setMeetSpaces] = useState<MeetSpaceSummary[]>([]);

  // Forms State
  const [newFormTitle, setNewFormTitle] = useState(`RGS Party Feedback - ${player.playerCode}`);
  const [formIdInput, setFormIdInput] = useState('');
  const [loadedForm, setLoadedForm] = useState<GoogleFormSummary | null>(null);

  // Contacts State
  const [contacts, setContacts] = useState<GoogleContactSummary[]>([]);
  const [contactGivenName, setContactGivenName] = useState('');
  const [contactEmail, setContactEmail] = useState('');
  const [contactPhone, setContactPhone] = useState('');

  // Classroom State
  const [courses, setCourses] = useState<ClassroomCourseSummary[]>([]);
  const [selectedCourseId, setSelectedCourseId] = useState('');
  const [courseWork, setCourseWork] = useState<ClassroomCourseWorkSummary[]>([]);

  // Chat State
  const [chatSpaces, setChatSpaces] = useState<GoogleChatSpaceSummary[]>([]);
  const [selectedChatSpace, setSelectedChatSpace] = useState('');
  const [chatMsgText, setChatMsgText] = useState('');
  const [chatAppNotConfigured, setChatAppNotConfigured] = useState(false);

  // Keep Fallback Note State
  const [keepFallbackNote, setKeepFallbackNote] = useState('');

  // Gmail State
  const [gmailMessages, setGmailMessages] = useState<GmailMessageSummary[]>([]);
  const [gmailTo, setGmailTo] = useState('');
  const [gmailSubject, setGmailSubject] = useState(`RGS Party Invite from ${player.displayName}`);
  const [gmailBody, setGmailBody] = useState(
    `Join my RAINAKSH GAMING SYSTEM (RGS) Voice Room #${player.roomId} for Draw & Guess and 3D Avatar Party!`
  );

  // Calendar State
  const [calendarEvents, setCalendarEvents] = useState<CalendarEventSummary[]>([]);
  const [eventTitle, setEventTitle] = useState(`RGS Party Night - Room #${player.roomId}`);
  const [eventStartLocal, setEventStartLocal] = useState(() => {
    const d = new Date(Date.now() + 60 * 60 * 1000);
    return d.toISOString().slice(0, 16);
  });
  const [eventDesc, setEventDesc] = useState(`Live Voice Room & Party Games on RGS (Code: ${player.playerCode})`);

  useEffect(() => {
    if (!open) return;
    setConnected(Boolean(getWorkspaceToken()));
    setAccountEmail(getWorkspaceAccountEmail());
    setStatusMsg(null);
  }, [open]);

  if (!open) return null;

  const notify = (ok: boolean, text: string) => {
    setStatusMsg({ ok, text });
  };

  const handleConnect = async () => {
    setLoading(true);
    setStatusMsg(null);
    try {
      const res = await connectGoogleWorkspace();
      setConnected(true);
      setAccountEmail(res.email);
      audioFx.coin();
      notify(true, `Connected Google Workspace${res.email ? ` (${res.email})` : ''}!`);
      try {
        const files = await listDriveFiles(15);
        setDriveFiles(files);
      } catch {
        // Non-blocking initial list
      }
    } catch (err) {
      audioFx.error();
      notify(false, err instanceof Error ? err.message : 'Failed to connect Google Workspace.');
    } finally {
      setLoading(false);
    }
  };

  const handleDisconnect = () => {
    clearWorkspaceToken();
    setConnected(false);
    setAccountEmail(null);
    setDriveFiles([]);
    setPickedFile(null);
    setLoadedSheet(null);
    setLoadedDoc(null);
    setLoadedSlide(null);
    setTaskLists([]);
    setTasks([]);
    setMeetSpaces([]);
    setLoadedForm(null);
    setContacts([]);
    setCourses([]);
    setCourseWork([]);
    setChatSpaces([]);
    setChatAppNotConfigured(false);
    setGmailMessages([]);
    setCalendarEvents([]);
    audioFx.tap();
    notify(true, 'Disconnected Google Workspace session from memory.');
  };

  const refreshDriveFiles = async () => {
    setLoading(true);
    try {
      const files = await listDriveFiles(20);
      setDriveFiles(files);
      notify(true, `Loaded ${files.length} recent Drive file(s).`);
    } catch (err) {
      notify(false, err instanceof Error ? err.message : 'Could not list Drive files.');
    } finally {
      setLoading(false);
    }
  };

  const handleOpenPicker = async () => {
    setLoading(true);
    try {
      const doc = await openGooglePicker();
      if (doc) {
        setPickedFile(doc);
        if (doc.mimeType.includes('spreadsheet')) {
          setSheetIdInput(doc.id);
          setTab('sheets');
        } else if (doc.mimeType.includes('document')) {
          setDocIdInput(doc.id);
          setTab('docs');
        } else if (doc.mimeType.includes('presentation')) {
          setSlideIdInput(doc.id);
          setTab('slides');
        } else if (doc.mimeType.includes('form')) {
          setFormIdInput(doc.id);
          setTab('forms');
        }
        notify(true, `Selected "${doc.name}" via Google Picker.`);
      }
    } catch (err) {
      notify(false, err instanceof Error ? err.message : 'Google Picker failed.');
    } finally {
      setLoading(false);
    }
  };

  // Drive mutations
  const requestDriveBackup = () => {
    const fileName = `RGS_Profile_Backup_${player.playerCode}.json`;
    setPendingConfirm({
      title: 'Confirm Google Drive Backup Upload',
      description: `Create a new JSON backup file "${fileName}" inside your Google Drive with your RGS profile stats, coins, charm, and social links?`,
      confirmLabel: 'Upload Backup to Drive',
      tone: 'primary',
      run: async () => {
        const payload = {
          app: 'RAINAKSH GAMING SYSTEM (RGS)',
          exportedAt: new Date().toISOString(),
          uid: player.uid,
          playerCode: player.playerCode,
          username: player.username,
          displayName: player.displayName,
          level: player.level,
          exp: player.exp,
          coins: player.coins,
          blueCoins: player.blueCoins ?? 0,
          orangeCoins: player.orangeCoins ?? 0,
          diamonds: player.diamonds,
          charm: player.charm,
          activeness: player.activeness,
          gamesPlayed: player.gamesPlayed,
          gamesWon: player.gamesWon,
          typingBestWpm: player.typingBestWpm ?? 0,
          socialLinks: player.socialLinks || {},
        };
        const created = await createOrUpdateDriveBackupFile({
          fileName,
          content: JSON.stringify(payload, null, 2),
          mimeType: 'application/json',
        });
        audioFx.victory();
        notify(true, `Uploaded "${created.name}" to Google Drive!`);
        await refreshDriveFiles();
      },
    });
  };

  const requestDeleteDriveFile = (file: DriveFileSummary) => {
    setPendingConfirm({
      title: 'Delete Google Drive File?',
      description: `This will permanently delete "${file.name}" from your Google Drive. This action cannot be undone.`,
      confirmLabel: 'Delete File',
      tone: 'danger',
      run: async () => {
        await deleteDriveFile(file.id);
        setDriveFiles((prev) => prev.filter((f) => f.id !== file.id));
        audioFx.tap();
        notify(true, `Deleted "${file.name}" from Google Drive.`);
      },
    });
  };

  // Sheets actions
  const requestCreateStatsSheet = () => {
    const cleanTitle = newSheetTitle.trim() || `RGS Stats - ${player.playerCode}`;
    setPendingConfirm({
      title: 'Create Google Sheet with RGS Stats?',
      description: `Create a new Google Spreadsheet "${cleanTitle}" and populate your level, coins, charm, win rate, and typing stats?`,
      confirmLabel: 'Create Google Sheet',
      tone: 'primary',
      run: async () => {
        const res = await createRgsStatsSpreadsheet({
          title: cleanTitle,
          rows: [
            ['Metric', 'Value', 'Player Code', 'Updated At'],
            ['Display Name', player.displayName, player.playerCode, new Date().toLocaleString()],
            ['Username', `@${player.username}`, player.playerCode, 'Active'],
            ['Level / EXP', `${player.level} (${player.exp} EXP)`, player.playerCode, 'Synced'],
            ['Gold Coins', player.coins, player.playerCode, 'Wallet'],
            ['Blue Coins / Orange Tokens', `${player.blueCoins ?? 0} / ${player.orangeCoins ?? 0}`, player.playerCode, 'Wallet'],
            ['Charm / Activeness', `${player.charm} / ${player.activeness}`, player.playerCode, 'Stage'],
            ['Games Played / Won', `${player.gamesPlayed} / ${player.gamesWon}`, player.playerCode, 'Rainaksh'],
            ['Typing Best WPM', player.typingBestWpm ?? 0, player.playerCode, 'Typing Rainaksh'],
          ],
        });
        setSheetIdInput(res.spreadsheetId);
        const full = await readSpreadsheetMetadataAndValues(res.spreadsheetId);
        setLoadedSheet(full);
        audioFx.victory();
        notify(true, `Created Google Sheet "${res.title}" (tab: ${res.sheetTitle})!`);
      },
    });
  };

  const handleLoadSheet = async () => {
    const id = sheetIdInput.trim();
    if (!id) return;
    setLoading(true);
    try {
      const res = await readSpreadsheetMetadataAndValues(id);
      setLoadedSheet(res);
      notify(true, `Loaded "${res.title}" (${res.firstSheetTitle}).`);
    } catch (err) {
      notify(false, err instanceof Error ? err.message : 'Failed to load spreadsheet.');
    } finally {
      setLoading(false);
    }
  };

  const requestAppendStatsRow = () => {
    const id = (loadedSheet?.spreadsheetId || sheetIdInput).trim();
    if (!id) return;
    setPendingConfirm({
      title: 'Append Row to Google Sheet?',
      description: `Append your latest RGS snapshot (Level ${player.level}, ${player.coins.toLocaleString()} Coins, ${player.charm.toLocaleString()} Charm) to spreadsheet "${loadedSheet?.title || id}"?`,
      confirmLabel: 'Append Snapshot Row',
      tone: 'primary',
      run: async () => {
        await appendToSpreadsheet(id, [
          [
            `Snapshot ${new Date().toLocaleDateString()}`,
            `Lv.${player.level} · ${player.coins} Coins · ${player.charm} Charm · ${player.gamesWon} Wins`,
            player.playerCode,
            new Date().toLocaleTimeString(),
          ],
        ]);
        const updated = await readSpreadsheetMetadataAndValues(id);
        setLoadedSheet(updated);
        audioFx.coin();
        notify(true, `Appended snapshot row to "${updated.firstSheetTitle}".`);
      },
    });
  };

  // Docs actions
  const requestCreatePortfolioDoc = (customTitle?: string, customBody?: string) => {
    const cleanTitle = customTitle?.trim() || newDocTitle.trim() || `RGS Profile Card - ${player.playerCode}`;
    const bodyText =
      customBody ||
      [
        `RAINAKSH GAMING SYSTEM (RGS) — Player Profile Portfolio\n`,
        `Player: ${player.displayName} (@${player.username})\n`,
        `Player ID: ${player.playerCode} | Voice Room ID: ${player.roomId}\n`,
        `Level: ${player.level} (${player.exp} EXP) | Charm: ${player.charm}\n`,
        `Wallet: ${player.coins.toLocaleString()} Gold Coins | ${player.diamonds} Diamonds\n`,
        `Party Games: ${player.gamesPlayed} Played, ${player.gamesWon} Won\n`,
        `Typing Rainaksh Best: ${player.typingBestWpm ?? 0} WPM\n\n`,
        `Bio:\n${player.bio || 'Ready for RGS Party Games & Voice Rooms!'}\n`,
      ].join('');

    setPendingConfirm({
      title: 'Create Google Doc?',
      description: `Create a new Google Doc titled "${cleanTitle}" in your Google Drive?`,
      confirmLabel: 'Create Google Doc',
      tone: 'primary',
      run: async () => {
        const res = await createRgsPortfolioDoc({ title: cleanTitle, bodyText });
        setDocIdInput(res.documentId);
        const summary = await readGoogleDocSummary(res.documentId);
        setLoadedDoc(summary);
        setTab('docs');
        audioFx.victory();
        notify(true, `Created Google Doc "${res.title}"!`);
      },
    });
  };

  const handleLoadDoc = async () => {
    const id = docIdInput.trim();
    if (!id) return;
    setLoading(true);
    try {
      const res = await readGoogleDocSummary(id);
      setLoadedDoc(res);
      notify(true, `Loaded Google Doc "${res.title}".`);
    } catch (err) {
      notify(false, err instanceof Error ? err.message : 'Could not read Google Doc.');
    } finally {
      setLoading(false);
    }
  };

  // Slides actions
  const requestCreatePresentation = () => {
    const cleanTitle = newSlideTitle.trim() || `RGS Showcase - ${player.playerCode}`;
    setPendingConfirm({
      title: 'Create Google Slides Presentation?',
      description: `Create a new Google Slides deck titled "${cleanTitle}" in your Google Drive?`,
      confirmLabel: 'Create Slides Deck',
      tone: 'primary',
      run: async () => {
        const res = await createRgsPresentation(cleanTitle);
        setSlideIdInput(res.presentationId);
        setLoadedSlide(res);
        audioFx.victory();
        notify(true, `Created Google Slides deck "${res.title}"!`);
      },
    });
  };

  const handleLoadSlide = async () => {
    if (!slideIdInput.trim()) return;
    setLoading(true);
    try {
      const res = await readPresentationSummary(slideIdInput);
      setLoadedSlide(res);
      notify(true, `Loaded presentation "${res.title}" (${res.slideCount} slide(s)).`);
    } catch (err) {
      notify(false, err instanceof Error ? err.message : 'Could not read presentation.');
    } finally {
      setLoading(false);
    }
  };

  // Tasks actions
  const loadTasksData = async (listId = selectedTaskListId) => {
    setLoading(true);
    try {
      const [lists, items] = await Promise.all([
        listGoogleTaskLists(),
        listGoogleTasks(listId),
      ]);
      setTaskLists(lists);
      setTasks(items);
      notify(true, `Loaded ${items.length} task(s) from Google Tasks.`);
    } catch (err) {
      notify(false, err instanceof Error ? err.message : 'Failed to load Google Tasks.');
    } finally {
      setLoading(false);
    }
  };

  const requestCreateTask = (overrideTitle?: string, overrideNotes?: string) => {
    const title = (overrideTitle ?? newTaskTitle).trim();
    if (!title) return;
    setPendingConfirm({
      title: 'Add Task to Google Tasks?',
      description: `Create task "${title}" inside your selected Google Tasks list?`,
      confirmLabel: 'Create Task',
      tone: 'primary',
      run: async () => {
        const created = await createGoogleTask({
          taskListId: selectedTaskListId,
          title,
          notes: (overrideNotes ?? newTaskNotes).trim(),
        });
        setTasks((prev) => [created, ...prev]);
        setNewTaskTitle('');
        setNewTaskNotes('');
        audioFx.coin();
        notify(true, `Added "${created.title}" to Google Tasks.`);
      },
    });
  };

  const requestToggleTask = (task: GoogleTaskItem) => {
    const nextCompleted = task.status !== 'completed';
    setPendingConfirm({
      title: nextCompleted ? 'Mark Task Completed?' : 'Reopen Google Task?',
      description: `Update status of "${task.title}" to ${nextCompleted ? 'Completed' : 'Needs Action'}?`,
      confirmLabel: nextCompleted ? 'Mark Completed' : 'Reopen Task',
      tone: 'primary',
      run: async () => {
        const updated = await toggleGoogleTaskStatus({
          taskListId: selectedTaskListId,
          taskId: task.id,
          completed: nextCompleted,
        });
        setTasks((prev) => prev.map((t) => (t.id === updated.id ? updated : t)));
        audioFx.tap();
        notify(true, `Updated task "${updated.title}".`);
      },
    });
  };

  const requestDeleteTask = (task: GoogleTaskItem) => {
    setPendingConfirm({
      title: 'Delete Google Task?',
      description: `Permanently delete task "${task.title}" from Google Tasks?`,
      confirmLabel: 'Delete Task',
      tone: 'danger',
      run: async () => {
        await deleteGoogleTask(selectedTaskListId, task.id);
        setTasks((prev) => prev.filter((t) => t.id !== task.id));
        audioFx.tap();
        notify(true, `Deleted task "${task.title}".`);
      },
    });
  };

  // Meet actions
  const requestCreateMeetSpace = () => {
    setPendingConfirm({
      title: 'Create Instant Google Meet Room?',
      description: 'Generate a live Google Meet space URL to share with your RGS Voice Room squad?',
      confirmLabel: 'Create Meet Room',
      tone: 'primary',
      run: async () => {
        const space = await createGoogleMeetSpace();
        setMeetSpaces((prev) => [space, ...prev]);
        audioFx.victory();
        notify(true, `Created Google Meet space (${space.meetingCode || 'ready'})!`);
      },
    });
  };

  // Forms actions
  const requestCreateForm = () => {
    const title = newFormTitle.trim() || `RGS Feedback - ${player.playerCode}`;
    setPendingConfirm({
      title: 'Create Google Form?',
      description: `Create a new Google Form "${title}" with a starter RGS party rating question?`,
      confirmLabel: 'Create Form',
      tone: 'primary',
      run: async () => {
        const created = await createRgsFeedbackForm(title);
        setFormIdInput(created.formId);
        setLoadedForm(created);
        audioFx.victory();
        notify(true, `Created Google Form "${created.title}"!`);
      },
    });
  };

  const handleLoadForm = async () => {
    if (!formIdInput.trim()) return;
    setLoading(true);
    try {
      const res = await readGoogleFormSummary(formIdInput);
      setLoadedForm(res);
      notify(true, `Loaded Form "${res.title}" (${res.questionCount} questions, ${res.responseCount ?? 0} responses).`);
    } catch (err) {
      notify(false, err instanceof Error ? err.message : 'Failed to load Google Form.');
    } finally {
      setLoading(false);
    }
  };

  // Contacts actions
  const loadContactsData = async () => {
    setLoading(true);
    try {
      const list = await listGoogleContacts(25);
      setContacts(list);
      notify(true, `Loaded ${list.length} contact(s) from Google Contacts.`);
    } catch (err) {
      notify(false, err instanceof Error ? err.message : 'Failed to load Contacts.');
    } finally {
      setLoading(false);
    }
  };

  const requestCreateContact = () => {
    if (!contactGivenName.trim()) return;
    setPendingConfirm({
      title: 'Add Contact to Google Contacts?',
      description: `Save "${contactGivenName.trim()}"${contactEmail ? ` (${contactEmail.trim()})` : ''} to your Google Contacts?`,
      confirmLabel: 'Save Contact',
      tone: 'primary',
      run: async () => {
        const created = await createGoogleContact({
          givenName: contactGivenName,
          email: contactEmail,
          phone: contactPhone,
        });
        setContacts((prev) => [created, ...prev]);
        setContactGivenName('');
        setContactEmail('');
        setContactPhone('');
        audioFx.coin();
        notify(true, `Saved contact "${created.displayName}".`);
      },
    });
  };

  const requestDeleteContact = (c: GoogleContactSummary) => {
    setPendingConfirm({
      title: 'Delete Google Contact?',
      description: `Permanently delete "${c.displayName}" from your Google Contacts?`,
      confirmLabel: 'Delete Contact',
      tone: 'danger',
      run: async () => {
        await deleteGoogleContact(c.resourceName);
        setContacts((prev) => prev.filter((item) => item.resourceName !== c.resourceName));
        audioFx.tap();
        notify(true, `Deleted contact "${c.displayName}".`);
      },
    });
  };

  // Classroom actions
  const loadCoursesData = async () => {
    setLoading(true);
    try {
      const list = await listClassroomCourses();
      setCourses(list);
      notify(true, `Loaded ${list.length} Google Classroom course(s).`);
    } catch (err) {
      notify(false, err instanceof Error ? err.message : 'Failed to load Classroom courses.');
    } finally {
      setLoading(false);
    }
  };

  const handleLoadCourseWork = async (courseId: string) => {
    setSelectedCourseId(courseId);
    setLoading(true);
    try {
      const items = await listClassroomCourseWork(courseId);
      setCourseWork(items);
      notify(true, `Loaded ${items.length} assignment(s).`);
    } catch (err) {
      notify(false, err instanceof Error ? err.message : 'Failed to load coursework.');
    } finally {
      setLoading(false);
    }
  };

  // Chat actions
  const loadChatSpacesData = async () => {
    setLoading(true);
    setChatAppNotConfigured(false);
    try {
      const list = await listGoogleChatSpaces();
      setChatSpaces(list);
      if (list.length > 0 && !selectedChatSpace) {
        setSelectedChatSpace(list[0].name);
      }
      notify(true, `Loaded ${list.length} Google Chat space(s).`);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to load Google Chat spaces.';
      if (msg.includes('404') || msg.toLowerCase().includes('chat app not found')) {
        setChatAppNotConfigured(true);
      }
      notify(false, msg);
    } finally {
      setLoading(false);
    }
  };

  const requestSendChatMessage = () => {
    if (!selectedChatSpace || !chatMsgText.trim()) return;
    setPendingConfirm({
      title: 'Send Google Chat Message?',
      description: `Post "${chatMsgText.trim().slice(0, 100)}" to Google Chat space "${selectedChatSpace}"?`,
      confirmLabel: 'Send Chat Message',
      tone: 'primary',
      run: async () => {
        await sendGoogleChatMessage(selectedChatSpace, chatMsgText);
        setChatMsgText('');
        audioFx.coin();
        notify(true, 'Sent message to Google Chat space!');
      },
    });
  };

  // Gmail actions
  const loadGmailData = async () => {
    setLoading(true);
    try {
      const list = await listGmailMessages(12);
      setGmailMessages(list);
      notify(true, `Loaded ${list.length} recent Gmail message(s).`);
    } catch (err) {
      notify(false, err instanceof Error ? err.message : 'Failed to load Gmail.');
    } finally {
      setLoading(false);
    }
  };

  const requestSendGmail = () => {
    if (!gmailTo.trim() || !gmailSubject.trim() || !gmailBody.trim()) return;
    setPendingConfirm({
      title: 'Send Email via Gmail?',
      description: `Send email "${gmailSubject.trim()}" to ${gmailTo.trim()} from your Gmail account?`,
      confirmLabel: 'Send Email',
      tone: 'primary',
      run: async () => {
        await sendGmailMessage({ to: gmailTo, subject: gmailSubject, body: gmailBody });
        audioFx.victory();
        notify(true, `Sent email to ${gmailTo.trim()} via Gmail!`);
        setGmailTo('');
      },
    });
  };

  const requestTrashGmail = (msg: GmailMessageSummary) => {
    setPendingConfirm({
      title: 'Move Email to Gmail Trash?',
      description: `Move "${msg.subject}" from ${msg.from} to your Gmail Trash?`,
      confirmLabel: 'Move to Trash',
      tone: 'danger',
      run: async () => {
        await trashGmailMessage(msg.id);
        setGmailMessages((prev) => prev.filter((m) => m.id !== msg.id));
        audioFx.tap();
        notify(true, `Moved "${msg.subject}" to Trash.`);
      },
    });
  };

  // Calendar actions
  const loadCalendarData = async () => {
    setLoading(true);
    try {
      const list = await listCalendarEvents(15);
      setCalendarEvents(list);
      notify(true, `Loaded ${list.length} upcoming Google Calendar event(s).`);
    } catch (err) {
      notify(false, err instanceof Error ? err.message : 'Failed to load Calendar events.');
    } finally {
      setLoading(false);
    }
  };

  const requestCreateCalendarEvent = () => {
    if (!eventTitle.trim() || !eventStartLocal) return;
    setPendingConfirm({
      title: 'Schedule Google Calendar Event?',
      description: `Create event "${eventTitle.trim()}" on your primary Google Calendar at ${new Date(eventStartLocal).toLocaleString()}?`,
      confirmLabel: 'Create Event',
      tone: 'primary',
      run: async () => {
        const created = await createCalendarEvent({
          summary: eventTitle,
          description: eventDesc,
          startIso: new Date(eventStartLocal).toISOString(),
          durationMinutes: 60,
        });
        setCalendarEvents((prev) => [created, ...prev]);
        audioFx.victory();
        notify(true, `Scheduled "${created.summary}" on Google Calendar!`);
      },
    });
  };

  const requestDeleteCalendarEvent = (ev: CalendarEventSummary) => {
    setPendingConfirm({
      title: 'Delete Google Calendar Event?',
      description: `Delete event "${ev.summary}" from your Google Calendar?`,
      confirmLabel: 'Delete Event',
      tone: 'danger',
      run: async () => {
        await deleteCalendarEvent(ev.id);
        setCalendarEvents((prev) => prev.filter((item) => item.id !== ev.id));
        audioFx.tap();
        notify(true, `Deleted "${ev.summary}" from Calendar.`);
      },
    });
  };

  const executeConfirmedAction = async () => {
    if (!pendingConfirm) return;
    const action = pendingConfirm;
    setPendingConfirm(null);
    setLoading(true);
    try {
      await action.run();
    } catch (err) {
      audioFx.error();
      notify(false, err instanceof Error ? err.message : 'Workspace operation failed.');
    } finally {
      setLoading(false);
    }
  };

  const tabs: { id: WorkspaceTab; label: string; icon: React.ReactNode }[] = [
    { id: 'drive', label: 'Drive & Picker', icon: <HardDrive className="w-3.5 h-3.5" /> },
    { id: 'sheets', label: 'Sheets', icon: <FileSpreadsheet className="w-3.5 h-3.5" /> },
    { id: 'docs', label: 'Docs', icon: <FileText className="w-3.5 h-3.5" /> },
    { id: 'slides', label: 'Slides', icon: <Presentation className="w-3.5 h-3.5" /> },
    { id: 'gmail', label: 'Gmail', icon: <Mail className="w-3.5 h-3.5" /> },
    { id: 'calendar', label: 'Calendar', icon: <Calendar className="w-3.5 h-3.5" /> },
    { id: 'tasks', label: 'Tasks', icon: <ListTodo className="w-3.5 h-3.5" /> },
    { id: 'meet', label: 'Meet', icon: <Video className="w-3.5 h-3.5" /> },
    { id: 'forms', label: 'Forms', icon: <ClipboardList className="w-3.5 h-3.5" /> },
    { id: 'contacts', label: 'Contacts', icon: <Users className="w-3.5 h-3.5" /> },
    { id: 'classroom', label: 'Classroom', icon: <GraduationCap className="w-3.5 h-3.5" /> },
    { id: 'chat', label: 'Chat', icon: <MessageSquare className="w-3.5 h-3.5" /> },
    { id: 'keep', label: 'Keep Notes', icon: <StickyNote className="w-3.5 h-3.5" /> },
  ];

  const chatConsoleUrl = `https://console.cloud.google.com/apis/api/chat.googleapis.com/hangouts-chat?project=${firebaseConfig.projectId}`;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-slate-950/75 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-label="Google Workspace Studio"
    >
      <div className="w-full max-w-4xl max-h-[92vh] rounded-3xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-2xl flex flex-col overflow-hidden">
        {/* Header */}
        <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 bg-gradient-to-r from-slate-900 via-indigo-950 to-slate-900 text-white flex items-center justify-between gap-3">
          <div className="min-w-0">
            <h2 className="font-display font-bold text-lg flex items-center gap-2">
              <HardDrive className="w-5 h-5 text-cyan-400" />
              Google Workspace Hub
            </h2>
            <p className="text-xs text-slate-300 truncate">
              Gmail, Calendar, Drive, Sheets, Docs, Slides, Tasks, Meet, Forms, Contacts, Classroom &amp; Chat
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close Google Workspace Hub"
            className="p-2 rounded-full bg-white/10 hover:bg-white/20 text-white transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Auth Connection Bar */}
        <div className="px-5 py-3 bg-slate-50 dark:bg-slate-950 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3">
          {connected ? (
            <>
              <div className="flex items-center gap-2 text-xs font-semibold text-emerald-600 dark:text-emerald-400">
                <CheckCircle2 className="w-4 h-4" />
                <span>
                  Connected to Google Workspace{accountEmail ? ` (${accountEmail})` : ''} · In-memory session
                </span>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={loading}
                  onClick={handleOpenPicker}
                  className="rgs-btn-3d inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-cyan-500 text-slate-950 text-xs font-bold"
                >
                  <FolderOpen className="w-3.5 h-3.5" />
                  Google Picker
                </button>
                <button
                  type="button"
                  onClick={handleDisconnect}
                  className="rgs-btn-3d inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-200 dark:bg-slate-800 text-xs font-semibold"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  Disconnect
                </button>
              </div>
            </>
          ) : (
            <div className="w-full flex flex-wrap items-center justify-between gap-3">
              <div className="text-xs text-slate-600 dark:text-slate-300">
                Authorize Workspace access to sync Drive, Sheets, Docs, Slides, Tasks, Meet, Forms, Contacts, Classroom &amp; Chat.
              </div>
              <button
                type="button"
                disabled={loading}
                onClick={handleConnect}
                className="rgs-btn-3d inline-flex items-center gap-2.5 px-4 py-2 rounded-xl bg-white text-slate-800 border border-slate-300 text-xs font-bold shadow-sm hover:bg-slate-50"
              >
                <svg className="w-4 h-4" viewBox="0 0 24 24" aria-hidden="true">
                  <path fill="#4285F4" d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17z" />
                  <path fill="#34A853" d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24z" />
                  <path fill="#FBBC05" d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14z" />
                  <path fill="#EA4335" d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96z" />
                </svg>
                {loading ? 'Connecting...' : 'Authorize Workspace'}
              </button>
            </div>
          )}
        </div>

        {/* Navigation Tabs */}
        <div className="px-5 pt-3 flex flex-wrap gap-1.5 border-b border-slate-200 dark:border-slate-800 pb-3">
          {tabs.map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => {
                audioFx.tap();
                setTab(t.id);
              }}
              className={`rgs-btn-3d inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold transition-all ${
                tab === t.id
                  ? 'rgs-btn-3d-active bg-gradient-to-r from-cyan-500 to-blue-600 text-white'
                  : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
              }`}
            >
              {t.icon}
              {t.label}
            </button>
          ))}
        </div>

        {/* Status Message */}
        {statusMsg && (
          <div
            className={`mx-5 mt-3 rounded-xl px-3.5 py-2 text-xs font-semibold ${
              statusMsg.ok
                ? 'bg-emerald-500/15 border border-emerald-500/30 text-emerald-600 dark:text-emerald-300'
                : 'bg-rose-500/15 border border-rose-500/30 text-rose-600 dark:text-rose-300'
            }`}
          >
            {statusMsg.text}
          </div>
        )}

        {/* Body */}
        <div className="p-5 overflow-y-auto space-y-4 flex-1">
          {!connected && tab !== 'keep' ? (
            <div className="rounded-2xl border border-dashed border-slate-300 dark:border-slate-700 p-8 text-center space-y-2">
              <UploadCloud className="w-10 h-10 mx-auto text-cyan-500" />
              <div className="font-bold text-sm">Authorize Google Workspace Above</div>
              <p className="text-xs text-slate-500 max-w-md mx-auto">
                Click &ldquo;Authorize Workspace&rdquo; to connect Drive, Sheets, Docs, Slides, Tasks, Meet, Forms, Contacts, Classroom, Chat, and Google Picker directly from your browser.
              </p>
            </div>
          ) : tab === 'drive' ? (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    disabled={loading}
                    onClick={requestDriveBackup}
                    className="rgs-btn-3d inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-amber-500 text-slate-950 text-xs font-bold"
                  >
                    <UploadCloud className="w-4 h-4" />
                    Backup Profile JSON to Drive
                  </button>
                  <button
                    type="button"
                    disabled={loading}
                    onClick={handleOpenPicker}
                    className="rgs-btn-3d inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-indigo-600 text-white text-xs font-bold"
                  >
                    <FolderOpen className="w-4 h-4" />
                    Browse with Picker
                  </button>
                </div>
                <button
                  type="button"
                  disabled={loading}
                  onClick={refreshDriveFiles}
                  className="rgs-btn-3d inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 text-xs font-semibold"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
                  Refresh Files
                </button>
              </div>

              {pickedFile && (
                <div className="rounded-xl bg-cyan-500/10 border border-cyan-500/30 p-3 flex items-center justify-between gap-2 text-xs">
                  <div>
                    <span className="font-bold text-cyan-600 dark:text-cyan-300">Picked: </span>
                    <span className="font-semibold">{pickedFile.name}</span>
                    <span className="text-slate-400 ml-2">({pickedFile.mimeType})</span>
                  </div>
                  {pickedFile.url && (
                    <a
                      href={pickedFile.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 text-cyan-500 font-bold hover:underline"
                    >
                      Open <ExternalLink className="w-3 h-3" />
                    </a>
                  )}
                </div>
              )}

              <div className="space-y-2">
                {driveFiles.length === 0 ? (
                  <div className="text-xs text-slate-400 text-center py-6">
                    Click &ldquo;Refresh Files&rdquo; to load your recent Google Drive files.
                  </div>
                ) : (
                  driveFiles.map((f) => (
                    <div
                      key={f.id}
                      className="flex items-center justify-between gap-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 px-3.5 py-2.5"
                    >
                      <div className="min-w-0">
                        <div className="text-xs font-bold truncate">{f.name}</div>
                        <div className="text-[11px] text-slate-400 truncate">
                          {f.mimeType} {f.modifiedTime ? `· ${new Date(f.modifiedTime).toLocaleDateString()}` : ''}
                        </div>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        {f.webViewLink && (
                          <a
                            href={f.webViewLink}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="px-2.5 py-1 rounded-lg bg-slate-200 dark:bg-slate-800 text-[11px] font-semibold inline-flex items-center gap-1"
                          >
                            Open <ExternalLink className="w-3 h-3" />
                          </a>
                        )}
                        <button
                          type="button"
                          onClick={() => requestDeleteDriveFile(f)}
                          className="p-1.5 rounded-lg bg-rose-500/10 text-rose-500 hover:bg-rose-500/20"
                          title="Delete file from Drive"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>
          ) : tab === 'sheets' ? (
            <div className="space-y-4">
              <div className="rounded-2xl border border-slate-200 dark:border-slate-800 p-4 space-y-3 bg-slate-50 dark:bg-slate-950">
                <div className="text-xs font-bold">Export Your RGS Stats to a New Google Sheet</div>
                <div className="flex flex-col sm:flex-row gap-2">
                  <input
                    type="text"
                    value={newSheetTitle}
                    onChange={(e) => setNewSheetTitle(e.target.value)}
                    placeholder="Spreadsheet Title"
                    className="flex-1 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs outline-none"
                  />
                  <button
                    type="button"
                    disabled={loading}
                    onClick={requestCreateStatsSheet}
                    className="rgs-btn-3d inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-500 text-slate-950 text-xs font-bold"
                  >
                    <Plus className="w-4 h-4" />
                    Create &amp; Export Sheet
                  </button>
                </div>
              </div>

              <div className="rounded-2xl border border-slate-200 dark:border-slate-800 p-4 space-y-3">
                <div className="text-xs font-bold">Inspect or Append to Existing Google Sheet</div>
                <div className="flex flex-col sm:flex-row gap-2">
                  <input
                    type="text"
                    value={sheetIdInput}
                    onChange={(e) => setSheetIdInput(e.target.value)}
                    placeholder="Paste Spreadsheet ID (or select via Google Picker)"
                    className="flex-1 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-xs outline-none font-mono"
                  />
                  <button
                    type="button"
                    disabled={loading || !sheetIdInput.trim()}
                    onClick={handleLoadSheet}
                    className="rgs-btn-3d px-4 py-2 rounded-xl bg-cyan-500 text-slate-950 text-xs font-bold disabled:opacity-45"
                  >
                    Load Sheet
                  </button>
                  <button
                    type="button"
                    disabled={loading || !sheetIdInput.trim()}
                    onClick={requestAppendStatsRow}
                    className="rgs-btn-3d px-4 py-2 rounded-xl bg-amber-500 text-slate-950 text-xs font-bold disabled:opacity-45"
                  >
                    Append Snapshot
                  </button>
                </div>

                {loadedSheet && (
                  <div className="space-y-2 pt-2">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-bold">
                        {loadedSheet.title} (Tab: {loadedSheet.firstSheetTitle})
                      </span>
                      {loadedSheet.spreadsheetUrl && (
                        <a
                          href={loadedSheet.spreadsheetUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="text-cyan-500 font-bold inline-flex items-center gap-1 hover:underline"
                        >
                          Open in Sheets <ExternalLink className="w-3 h-3" />
                        </a>
                      )}
                    </div>
                    <div className="overflow-x-auto rounded-xl border border-slate-200 dark:border-slate-800">
                      <table className="w-full text-left text-[11px]">
                        <tbody>
                          {loadedSheet.rows.slice(0, 10).map((row, rIdx) => (
                            <tr
                              key={rIdx}
                              className={rIdx === 0 ? 'bg-slate-100 dark:bg-slate-800 font-bold' : 'border-t border-slate-200 dark:border-slate-800'}
                            >
                              {row.map((cell, cIdx) => (
                                <td key={cIdx} className="px-2.5 py-1.5 whitespace-nowrap">
                                  {cell}
                                </td>
                              ))}
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                )}
              </div>
            </div>
          ) : tab === 'docs' ? (
            <div className="space-y-4">
              <div className="rounded-2xl border border-slate-200 dark:border-slate-800 p-4 space-y-3 bg-slate-50 dark:bg-slate-950">
                <div className="text-xs font-bold">Generate Your RGS Profile Card in Google Docs</div>
                <div className="flex flex-col sm:flex-row gap-2">
                  <input
                    type="text"
                    value={newDocTitle}
                    onChange={(e) => setNewDocTitle(e.target.value)}
                    placeholder="Google Doc Title"
                    className="flex-1 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs outline-none"
                  />
                  <button
                    type="button"
                    disabled={loading}
                    onClick={() => requestCreatePortfolioDoc()}
                    className="rgs-btn-3d inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl bg-blue-600 text-white text-xs font-bold"
                  >
                    <Plus className="w-4 h-4" />
                    Create Google Doc
                  </button>
                </div>
              </div>

              <div className="rounded-2xl border border-slate-200 dark:border-slate-800 p-4 space-y-3">
                <div className="text-xs font-bold">Read an Existing Google Doc</div>
                <div className="flex flex-col sm:flex-row gap-2">
                  <input
                    type="text"
                    value={docIdInput}
                    onChange={(e) => setDocIdInput(e.target.value)}
                    placeholder="Paste Document ID (or select via Google Picker)"
                    className="flex-1 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-xs outline-none font-mono"
                  />
                  <button
                    type="button"
                    disabled={loading || !docIdInput.trim()}
                    onClick={handleLoadDoc}
                    className="rgs-btn-3d px-4 py-2 rounded-xl bg-cyan-500 text-slate-950 text-xs font-bold disabled:opacity-45"
                  >
                    Load Doc
                  </button>
                </div>
                {loadedDoc && (
                  <div className="rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 p-3 space-y-1.5">
                    <div className="flex items-center justify-between text-xs font-bold">
                      <span>{loadedDoc.title}</span>
                      <a
                        href={`https://docs.google.com/document/d/${loadedDoc.documentId}/edit`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="text-cyan-500 inline-flex items-center gap-1 hover:underline"
                      >
                        Edit in Docs <ExternalLink className="w-3 h-3" />
                      </a>
                    </div>
                    <pre className="text-[11px] whitespace-pre-wrap text-slate-600 dark:text-slate-300 font-sans">
                      {loadedDoc.previewText || '(Empty document)'}
                    </pre>
                  </div>
                )}
              </div>
            </div>
          ) : tab === 'slides' ? (
            <div className="space-y-4">
              <div className="rounded-2xl border border-slate-200 dark:border-slate-800 p-4 space-y-3 bg-slate-50 dark:bg-slate-950">
                <div className="text-xs font-bold">Create a Google Slides Presentation Deck</div>
                <div className="flex flex-col sm:flex-row gap-2">
                  <input
                    type="text"
                    value={newSlideTitle}
                    onChange={(e) => setNewSlideTitle(e.target.value)}
                    placeholder="Presentation Title"
                    className="flex-1 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs outline-none"
                  />
                  <button
                    type="button"
                    disabled={loading}
                    onClick={requestCreatePresentation}
                    className="rgs-btn-3d inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl bg-amber-500 text-slate-950 text-xs font-bold"
                  >
                    <Plus className="w-4 h-4" />
                    Create Slides Deck
                  </button>
                </div>
              </div>

              <div className="rounded-2xl border border-slate-200 dark:border-slate-800 p-4 space-y-3">
                <div className="text-xs font-bold">Load Presentation Details</div>
                <div className="flex flex-col sm:flex-row gap-2">
                  <input
                    type="text"
                    value={slideIdInput}
                    onChange={(e) => setSlideIdInput(e.target.value)}
                    placeholder="Paste Presentation ID"
                    className="flex-1 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-xs outline-none font-mono"
                  />
                  <button
                    type="button"
                    disabled={loading || !slideIdInput.trim()}
                    onClick={handleLoadSlide}
                    className="rgs-btn-3d px-4 py-2 rounded-xl bg-cyan-500 text-slate-950 text-xs font-bold disabled:opacity-45"
                  >
                    Load Slides
                  </button>
                </div>
                {loadedSlide && (
                  <div className="rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 p-3 flex items-center justify-between text-xs">
                    <div>
                      <div className="font-bold">{loadedSlide.title}</div>
                      <div className="text-slate-400">{loadedSlide.slideCount} slide(s) · ID: {loadedSlide.presentationId}</div>
                    </div>
                    <a
                      href={loadedSlide.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-cyan-500 font-bold inline-flex items-center gap-1 hover:underline"
                    >
                      Open Slides <ExternalLink className="w-3 h-3" />
                    </a>
                  </div>
                )}
              </div>
            </div>
          ) : tab === 'tasks' ? (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <select
                    value={selectedTaskListId}
                    onChange={(e) => {
                      setSelectedTaskListId(e.target.value);
                      loadTasksData(e.target.value);
                    }}
                    className="rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-1.5 text-xs font-semibold"
                  >
                    <option value="@default">Default Task List</option>
                    {taskLists.map((l) => (
                      <option key={l.id} value={l.id}>
                        {l.title}
                      </option>
                    ))}
                  </select>
                </div>
                <button
                  type="button"
                  disabled={loading}
                  onClick={() => loadTasksData(selectedTaskListId)}
                  className="rgs-btn-3d inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-100 dark:bg-slate-800 text-xs font-semibold"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
                  Sync Google Tasks
                </button>
              </div>

              <div className="rounded-2xl border border-slate-200 dark:border-slate-800 p-3.5 bg-slate-50 dark:bg-slate-950 space-y-2">
                <div className="text-xs font-bold">Add RGS Goal / Party Reminder to Google Tasks</div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  <input
                    type="text"
                    value={newTaskTitle}
                    onChange={(e) => setNewTaskTitle(e.target.value)}
                    placeholder="Task title (e.g., Host 8 PM Draw & Guess)"
                    className="rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs outline-none"
                  />
                  <input
                    type="text"
                    value={newTaskNotes}
                    onChange={(e) => setNewTaskNotes(e.target.value)}
                    placeholder="Optional notes..."
                    className="rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs outline-none"
                  />
                  <button
                    type="button"
                    disabled={loading || !newTaskTitle.trim()}
                    onClick={() => requestCreateTask()}
                    className="rgs-btn-3d inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl bg-cyan-500 text-slate-950 text-xs font-bold disabled:opacity-45"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    Add Task
                  </button>
                </div>
              </div>

              <div className="space-y-2">
                {tasks.length === 0 ? (
                  <div className="text-xs text-slate-400 text-center py-6">
                    Click &ldquo;Sync Google Tasks&rdquo; to load your tasks.
                  </div>
                ) : (
                  tasks.map((task) => (
                    <div
                      key={task.id}
                      className="flex items-center justify-between gap-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 px-3.5 py-2.5"
                    >
                      <button
                        type="button"
                        onClick={() => requestToggleTask(task)}
                        className="flex items-center gap-2.5 text-left min-w-0 flex-1"
                      >
                        <span
                          className={`w-4 h-4 rounded-md border flex items-center justify-center shrink-0 ${
                            task.status === 'completed'
                              ? 'bg-emerald-500 border-emerald-500 text-white'
                              : 'border-slate-400'
                          }`}
                        >
                          {task.status === 'completed' && '✓'}
                        </span>
                        <div className="min-w-0">
                          <div
                            className={`text-xs font-bold truncate ${
                              task.status === 'completed' ? 'line-through text-slate-400' : ''
                            }`}
                          >
                            {task.title}
                          </div>
                          {task.notes && (
                            <div className="text-[11px] text-slate-400 truncate">{task.notes}</div>
                          )}
                        </div>
                      </button>
                      <button
                        type="button"
                        onClick={() => requestDeleteTask(task)}
                        className="p-1.5 rounded-lg bg-rose-500/10 text-rose-500 hover:bg-rose-500/20"
                        title="Delete task"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ))
                )}
              </div>
            </div>
          ) : tab === 'meet' ? (
            <div className="space-y-4">
              <div className="rounded-2xl border border-slate-200 dark:border-slate-800 p-4 bg-slate-50 dark:bg-slate-950 flex flex-wrap items-center justify-between gap-3">
                <div>
                  <div className="text-xs font-bold">Launch Instant Google Meet Video Space</div>
                  <div className="text-[11px] text-slate-500">
                    Create a dedicated Google Meet room link for RGS clan meetings or voice party video calls.
                  </div>
                </div>
                <button
                  type="button"
                  disabled={loading}
                  onClick={requestCreateMeetSpace}
                  className="rgs-btn-3d inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-500 text-slate-950 text-xs font-bold"
                >
                  <Video className="w-4 h-4" />
                  Create Meet Room
                </button>
              </div>
              <div className="space-y-2">
                {meetSpaces.length === 0 ? (
                  <div className="text-xs text-slate-400 text-center py-6">
                    No Google Meet spaces created in this session yet.
                  </div>
                ) : (
                  meetSpaces.map((m) => (
                    <div
                      key={m.name}
                      className="flex items-center justify-between gap-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 px-3.5 py-2.5"
                    >
                      <div className="min-w-0">
                        <div className="text-xs font-bold">Meet Code: {m.meetingCode || m.name}</div>
                        <div className="text-[11px] text-cyan-500 truncate">{m.meetingUri}</div>
                      </div>
                      {m.meetingUri && (
                        <a
                          href={m.meetingUri}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="rgs-btn-3d px-3 py-1.5 rounded-xl bg-cyan-500 text-slate-950 text-xs font-bold inline-flex items-center gap-1 shrink-0"
                        >
                          Join Meet <ExternalLink className="w-3 h-3" />
                        </a>
                      )}
                    </div>
                  ))
                )}
              </div>
            </div>
          ) : tab === 'forms' ? (
            <div className="space-y-4">
              <div className="rounded-2xl border border-slate-200 dark:border-slate-800 p-4 space-y-3 bg-slate-50 dark:bg-slate-950">
                <div className="text-xs font-bold">Create a Google Form for Squad &amp; Party Feedback</div>
                <div className="flex flex-col sm:flex-row gap-2">
                  <input
                    type="text"
                    value={newFormTitle}
                    onChange={(e) => setNewFormTitle(e.target.value)}
                    placeholder="Form Title"
                    className="flex-1 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs outline-none"
                  />
                  <button
                    type="button"
                    disabled={loading}
                    onClick={requestCreateForm}
                    className="rgs-btn-3d inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl bg-purple-600 text-white text-xs font-bold"
                  >
                    <Plus className="w-4 h-4" />
                    Create Form
                  </button>
                </div>
              </div>

              <div className="rounded-2xl border border-slate-200 dark:border-slate-800 p-4 space-y-3">
                <div className="text-xs font-bold">Inspect Form &amp; Response Count</div>
                <div className="flex flex-col sm:flex-row gap-2">
                  <input
                    type="text"
                    value={formIdInput}
                    onChange={(e) => setFormIdInput(e.target.value)}
                    placeholder="Paste Google Form ID"
                    className="flex-1 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-xs outline-none font-mono"
                  />
                  <button
                    type="button"
                    disabled={loading || !formIdInput.trim()}
                    onClick={handleLoadForm}
                    className="rgs-btn-3d px-4 py-2 rounded-xl bg-cyan-500 text-slate-950 text-xs font-bold disabled:opacity-45"
                  >
                    Load Form
                  </button>
                </div>
                {loadedForm && (
                  <div className="rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 p-3 flex items-center justify-between text-xs">
                    <div>
                      <div className="font-bold">{loadedForm.title}</div>
                      <div className="text-slate-400">
                        {loadedForm.questionCount} question(s) · {loadedForm.responseCount ?? 0} response(s)
                      </div>
                    </div>
                    {loadedForm.responderUri && (
                      <a
                        href={loadedForm.responderUri}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="text-cyan-500 font-bold inline-flex items-center gap-1 hover:underline"
                      >
                        Open Form <ExternalLink className="w-3 h-3" />
                      </a>
                    )}
                  </div>
                )}
              </div>
            </div>
          ) : tab === 'contacts' ? (
            <div className="space-y-4">
              <div className="flex items-center justify-between gap-2">
                <div className="text-xs font-bold">Google Contacts (People API)</div>
                <button
                  type="button"
                  disabled={loading}
                  onClick={loadContactsData}
                  className="rgs-btn-3d inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-100 dark:bg-slate-800 text-xs font-semibold"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
                  Load Contacts
                </button>
              </div>

              <div className="rounded-2xl border border-slate-200 dark:border-slate-800 p-3.5 bg-slate-50 dark:bg-slate-950 grid grid-cols-1 sm:grid-cols-4 gap-2">
                <input
                  type="text"
                  value={contactGivenName}
                  onChange={(e) => setContactGivenName(e.target.value)}
                  placeholder="Friend Name"
                  className="rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs outline-none"
                />
                <input
                  type="email"
                  value={contactEmail}
                  onChange={(e) => setContactEmail(e.target.value)}
                  placeholder="Email (optional)"
                  className="rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs outline-none"
                />
                <input
                  type="tel"
                  value={contactPhone}
                  onChange={(e) => setContactPhone(e.target.value)}
                  placeholder="Phone (optional)"
                  className="rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs outline-none"
                />
                <button
                  type="button"
                  disabled={loading || !contactGivenName.trim()}
                  onClick={requestCreateContact}
                  className="rgs-btn-3d inline-flex items-center justify-center gap-1 px-3 py-2 rounded-xl bg-emerald-500 text-slate-950 text-xs font-bold disabled:opacity-45"
                >
                  <Plus className="w-3.5 h-3.5" />
                  Add Contact
                </button>
              </div>

              <div className="space-y-2">
                {contacts.length === 0 ? (
                  <div className="text-xs text-slate-400 text-center py-6">
                    Click &ldquo;Load Contacts&rdquo; to browse your Google Contacts.
                  </div>
                ) : (
                  contacts.map((c) => (
                    <div
                      key={c.resourceName}
                      className="flex items-center justify-between gap-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 px-3.5 py-2.5"
                    >
                      <div className="min-w-0">
                        <div className="text-xs font-bold truncate">{c.displayName}</div>
                        <div className="text-[11px] text-slate-400 truncate">
                          {[c.email, c.phone].filter(Boolean).join(' · ') || c.resourceName}
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => requestDeleteContact(c)}
                        className="p-1.5 rounded-lg bg-rose-500/10 text-rose-500 hover:bg-rose-500/20"
                        title="Delete contact"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ))
                )}
              </div>
            </div>
          ) : tab === 'classroom' ? (
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <div className="text-xs font-bold">Google Classroom Courses &amp; Assignments</div>
                <button
                  type="button"
                  disabled={loading}
                  onClick={loadCoursesData}
                  className="rgs-btn-3d inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-100 dark:bg-slate-800 text-xs font-semibold"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
                  Load Courses
                </button>
              </div>
              {courses.length === 0 ? (
                <div className="text-xs text-slate-400 text-center py-6">
                  Click &ldquo;Load Courses&rdquo; to view your Google Classroom classes.
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {courses.map((course) => (
                    <div
                      key={course.id}
                      className={`rounded-2xl border p-3.5 space-y-2 ${
                        selectedCourseId === course.id
                          ? 'border-cyan-500 bg-cyan-500/5'
                          : 'border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950'
                      }`}
                    >
                      <div className="text-xs font-bold">{course.name}</div>
                      {course.section && <div className="text-[11px] text-slate-400">{course.section}</div>}
                      <div className="flex items-center justify-between pt-1">
                        <button
                          type="button"
                          onClick={() => handleLoadCourseWork(course.id)}
                          className="rgs-btn-3d px-3 py-1 rounded-lg bg-cyan-500 text-slate-950 text-[11px] font-bold"
                        >
                          View Coursework
                        </button>
                        {course.alternateLink && (
                          <a
                            href={course.alternateLink}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="text-[11px] text-cyan-500 font-semibold inline-flex items-center gap-1 hover:underline"
                          >
                            Open <ExternalLink className="w-3 h-3" />
                          </a>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}
              {courseWork.length > 0 && (
                <div className="rounded-2xl border border-slate-200 dark:border-slate-800 p-3.5 space-y-2">
                  <div className="text-xs font-bold">Coursework Items</div>
                  {courseWork.map((cw) => (
                    <div key={cw.id} className="flex items-center justify-between text-xs border-t border-slate-100 dark:border-slate-800 pt-2">
                      <span className="font-medium">{cw.title}</span>
                      {cw.alternateLink && (
                        <a
                          href={cw.alternateLink}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="text-cyan-500 font-semibold inline-flex items-center gap-1 hover:underline"
                        >
                          Open <ExternalLink className="w-3 h-3" />
                        </a>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>
          ) : tab === 'chat' ? (
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <div className="text-xs font-bold">Google Chat Spaces</div>
                <button
                  type="button"
                  disabled={loading}
                  onClick={loadChatSpacesData}
                  className="rgs-btn-3d inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-100 dark:bg-slate-800 text-xs font-semibold"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
                  Load Spaces
                </button>
              </div>

              {chatAppNotConfigured && (
                <div className="rounded-2xl border border-amber-500/40 bg-amber-500/10 p-3.5 text-xs space-y-1.5 text-amber-800 dark:text-amber-200">
                  <div className="font-bold">Google Chat App Configuration Required</div>
                  <p>
                    Google Chat requires a Business/Enterprise Google Workspace account and one-time Chat app setup (App name, Avatar URL, Description) in Google Cloud Console before messages can be listed or sent.
                  </p>
                  <a
                    href={chatConsoleUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 font-bold underline"
                  >
                    Configure Google Chat API in Console <ExternalLink className="w-3 h-3" />
                  </a>
                </div>
              )}

              {chatSpaces.length > 0 && (
                <div className="rounded-2xl border border-slate-200 dark:border-slate-800 p-4 space-y-3 bg-slate-50 dark:bg-slate-950">
                  <select
                    value={selectedChatSpace}
                    onChange={(e) => setSelectedChatSpace(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs font-semibold"
                  >
                    {chatSpaces.map((s) => (
                      <option key={s.name} value={s.name}>
                        {s.displayName || s.name} ({s.spaceType || 'SPACE'})
                      </option>
                    ))}
                  </select>
                  <div className="flex gap-2">
                    <input
                      type="text"
                      value={chatMsgText}
                      onChange={(e) => setChatMsgText(e.target.value)}
                      placeholder="Write message for Google Chat space..."
                      className="flex-1 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs outline-none"
                    />
                    <button
                      type="button"
                      disabled={loading || !chatMsgText.trim()}
                      onClick={requestSendChatMessage}
                      className="rgs-btn-3d inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-cyan-500 text-slate-950 text-xs font-bold disabled:opacity-45"
                    >
                      <Send className="w-3.5 h-3.5" />
                      Send
                    </button>
                  </div>
                </div>
              )}
            </div>
          ) : tab === 'gmail' ? (
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <div className="text-xs font-bold">Gmail Inbox &amp; Squad Invites</div>
                <button
                  type="button"
                  disabled={loading}
                  onClick={loadGmailData}
                  className="rgs-btn-3d inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-100 dark:bg-slate-800 text-xs font-semibold"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
                  Load Inbox
                </button>
              </div>

              <div className="rounded-2xl border border-slate-200 dark:border-slate-800 p-4 space-y-2.5 bg-slate-50 dark:bg-slate-950">
                <div className="text-xs font-bold">Compose &amp; Send Email via Gmail</div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <input
                    type="email"
                    value={gmailTo}
                    onChange={(e) => setGmailTo(e.target.value)}
                    placeholder="Recipient email (e.g., friend@gmail.com)"
                    className="rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs outline-none"
                  />
                  <input
                    type="text"
                    value={gmailSubject}
                    onChange={(e) => setGmailSubject(e.target.value)}
                    placeholder="Subject"
                    className="rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs outline-none"
                  />
                </div>
                <textarea
                  rows={2}
                  value={gmailBody}
                  onChange={(e) => setGmailBody(e.target.value)}
                  placeholder="Write email message..."
                  className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-2.5 text-xs outline-none resize-none"
                />
                <button
                  type="button"
                  disabled={loading || !gmailTo.trim() || !gmailSubject.trim()}
                  onClick={requestSendGmail}
                  className="rgs-btn-3d inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-rose-500 text-white text-xs font-bold disabled:opacity-45"
                >
                  <Send className="w-3.5 h-3.5" />
                  Send Gmail
                </button>
              </div>

              <div className="space-y-2">
                {gmailMessages.length === 0 ? (
                  <div className="text-xs text-slate-400 text-center py-6">
                    Click &ldquo;Load Inbox&rdquo; to read your recent Gmail messages.
                  </div>
                ) : (
                  gmailMessages.map((msg) => (
                    <div
                      key={msg.id}
                      className="flex items-start justify-between gap-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 px-3.5 py-2.5"
                    >
                      <div className="min-w-0 space-y-0.5">
                        <div className="text-xs font-bold truncate">{msg.subject}</div>
                        <div className="text-[11px] text-cyan-600 dark:text-cyan-400 truncate">{msg.from}</div>
                        <div className="text-[11px] text-slate-500 line-clamp-2">{msg.snippet}</div>
                      </div>
                      <button
                        type="button"
                        onClick={() => requestTrashGmail(msg)}
                        className="p-1.5 rounded-lg bg-rose-500/10 text-rose-500 hover:bg-rose-500/20 shrink-0"
                        title="Move to Trash"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ))
                )}
              </div>
            </div>
          ) : tab === 'calendar' ? (
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <div className="text-xs font-bold">Google Calendar Party Schedule</div>
                <button
                  type="button"
                  disabled={loading}
                  onClick={loadCalendarData}
                  className="rgs-btn-3d inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-100 dark:bg-slate-800 text-xs font-semibold"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
                  Load Events
                </button>
              </div>

              <div className="rounded-2xl border border-slate-200 dark:border-slate-800 p-4 space-y-2.5 bg-slate-50 dark:bg-slate-950">
                <div className="text-xs font-bold">Schedule RGS Voice Room / Tournament Event</div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <input
                    type="text"
                    value={eventTitle}
                    onChange={(e) => setEventTitle(e.target.value)}
                    placeholder="Event Title"
                    className="rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs outline-none"
                  />
                  <input
                    type="datetime-local"
                    value={eventStartLocal}
                    onChange={(e) => setEventStartLocal(e.target.value)}
                    className="rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs outline-none"
                  />
                </div>
                <input
                  type="text"
                  value={eventDesc}
                  onChange={(e) => setEventDesc(e.target.value)}
                  placeholder="Event description or Voice Room details..."
                  className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs outline-none"
                />
                <button
                  type="button"
                  disabled={loading || !eventTitle.trim()}
                  onClick={requestCreateCalendarEvent}
                  className="rgs-btn-3d inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-blue-600 text-white text-xs font-bold disabled:opacity-45"
                >
                  <Plus className="w-3.5 h-3.5" />
                  Schedule on Google Calendar
                </button>
              </div>

              <div className="space-y-2">
                {calendarEvents.length === 0 ? (
                  <div className="text-xs text-slate-400 text-center py-6">
                    Click &ldquo;Load Events&rdquo; to view your upcoming Google Calendar schedule.
                  </div>
                ) : (
                  calendarEvents.map((ev) => (
                    <div
                      key={ev.id}
                      className="flex items-center justify-between gap-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 px-3.5 py-2.5"
                    >
                      <div className="min-w-0">
                        <div className="text-xs font-bold truncate">{ev.summary}</div>
                        <div className="text-[11px] text-slate-400 truncate">
                          {ev.start ? new Date(ev.start).toLocaleString() : 'All day'}
                        </div>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        {ev.htmlLink && (
                          <a
                            href={ev.htmlLink}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="px-2.5 py-1 rounded-lg bg-slate-200 dark:bg-slate-800 text-[11px] font-semibold inline-flex items-center gap-1"
                          >
                            Open <ExternalLink className="w-3 h-3" />
                          </a>
                        )}
                        <button
                          type="button"
                          onClick={() => requestDeleteCalendarEvent(ev)}
                          className="p-1.5 rounded-lg bg-rose-500/10 text-rose-500 hover:bg-rose-500/20"
                          title="Delete event"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>
          ) : (
            <div className="space-y-4">
              <div className="rounded-2xl border border-amber-500/40 bg-amber-500/10 p-4 space-y-2 text-xs text-amber-800 dark:text-amber-200">
                <div className="font-bold flex items-center gap-1.5">
                  <StickyNote className="w-4 h-4" />
                  Google Keep API Notice &amp; Quick Note Export
                </div>
                <p>
                  Google Keep API (`keep.googleapis.com`) is restricted to Enterprise Google Workspace domains with service-account domain-wide delegation and cannot be authorized via standard consumer Gmail popups. Save your quick RGS notes directly to <strong>Google Docs</strong> or <strong>Google Tasks</strong> below instead!
                </p>
              </div>
              <div className="rounded-2xl border border-slate-200 dark:border-slate-800 p-4 space-y-3 bg-slate-50 dark:bg-slate-950">
                <textarea
                  rows={4}
                  value={keepFallbackNote}
                  onChange={(e) => setKeepFallbackNote(e.target.value)}
                  placeholder="Write quick party room notes, tournament scores, or reminders..."
                  className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-3 text-xs outline-none resize-none"
                />
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    disabled={!connected || !keepFallbackNote.trim()}
                    onClick={() =>
                      requestCreatePortfolioDoc(
                        `RGS Quick Note - ${new Date().toLocaleDateString()}`,
                        keepFallbackNote
                      )
                    }
                    className="rgs-btn-3d inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-blue-600 text-white text-xs font-bold disabled:opacity-45"
                  >
                    <FileText className="w-3.5 h-3.5" />
                    Save Note to Google Docs
                  </button>
                  <button
                    type="button"
                    disabled={!connected || !keepFallbackNote.trim()}
                    onClick={() =>
                      requestCreateTask(
                        keepFallbackNote.trim().slice(0, 80),
                        keepFallbackNote.trim()
                      )
                    }
                    className="rgs-btn-3d inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-cyan-500 text-slate-950 text-xs font-bold disabled:opacity-45"
                  >
                    <ListTodo className="w-3.5 h-3.5" />
                    Save Note to Google Tasks
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Explicit Confirmation Dialog for Mutating/Destructive Workspace Actions */}
      {pendingConfirm && (
        <div
          className="fixed inset-0 z-[60] flex items-center justify-center p-4 bg-slate-950/80 backdrop-blur-sm"
          role="alertdialog"
          aria-modal="true"
        >
          <div className="w-full max-w-md rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-5 shadow-2xl space-y-4">
            <div className="flex items-start gap-3">
              <div
                className={`p-2 rounded-xl shrink-0 ${
                  pendingConfirm.tone === 'danger'
                    ? 'bg-rose-500/15 text-rose-500'
                    : 'bg-cyan-500/15 text-cyan-500'
                }`}
              >
                <ShieldAlert className="w-5 h-5" />
              </div>
              <div className="space-y-1">
                <h3 className="font-bold text-sm">{pendingConfirm.title}</h3>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  {pendingConfirm.description}
                </p>
              </div>
            </div>
            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setPendingConfirm(null)}
                className="px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={executeConfirmedAction}
                className={`rgs-btn-3d rgs-btn-3d-active px-4 py-2 rounded-xl text-xs font-bold ${
                  pendingConfirm.tone === 'danger'
                    ? 'bg-rose-500 text-white'
                    : 'bg-cyan-500 text-slate-950'
                }`}
              >
                {pendingConfirm.confirmLabel}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
