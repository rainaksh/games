import { getApps, initializeApp } from 'firebase/app';
import { getAuth, GoogleAuthProvider, signInWithPopup, signOut } from 'firebase/auth';
import firebaseConfig from '../../firebase-applet-config.json';

const WORKSPACE_OAUTH_APP_NAME = 'rgs_workspace_oauth';

function getWorkspaceOAuthAuth() {
  const existing = getApps().find((a) => a.name === WORKSPACE_OAUTH_APP_NAME);
  const workspaceApp = existing || initializeApp(firebaseConfig, WORKSPACE_OAUTH_APP_NAME);
  return getAuth(workspaceApp);
}

export const WORKSPACE_SCOPES: string[] = [
  // Drive & Picker
  'https://www.googleapis.com/auth/drive',
  'https://www.googleapis.com/auth/drive.file',
  'https://www.googleapis.com/auth/drive.readonly',
  'https://www.googleapis.com/auth/drive.metadata.readonly',
  // Sheets
  'https://www.googleapis.com/auth/spreadsheets',
  'https://www.googleapis.com/auth/spreadsheets.readonly',
  // Docs
  'https://www.googleapis.com/auth/documents',
  'https://www.googleapis.com/auth/documents.readonly',
  // Tasks
  'https://www.googleapis.com/auth/tasks',
  'https://www.googleapis.com/auth/tasks.readonly',
  // Classroom
  'https://www.googleapis.com/auth/classroom.addons.student',
  'https://www.googleapis.com/auth/classroom.addons.teacher',
  'https://www.googleapis.com/auth/classroom.announcements',
  'https://www.googleapis.com/auth/classroom.announcements.readonly',
  'https://www.googleapis.com/auth/classroom.courses',
  'https://www.googleapis.com/auth/classroom.courses.readonly',
  'https://www.googleapis.com/auth/classroom.coursework.me',
  'https://www.googleapis.com/auth/classroom.coursework.me.readonly',
  'https://www.googleapis.com/auth/classroom.coursework.students',
  'https://www.googleapis.com/auth/classroom.coursework.students.readonly',
  'https://www.googleapis.com/auth/classroom.courseworkmaterials',
  'https://www.googleapis.com/auth/classroom.courseworkmaterials.readonly',
  'https://www.googleapis.com/auth/classroom.guardianlinks.me.readonly',
  'https://www.googleapis.com/auth/classroom.guardianlinks.students',
  'https://www.googleapis.com/auth/classroom.guardianlinks.students.readonly',
  'https://www.googleapis.com/auth/classroom.profile.emails',
  'https://www.googleapis.com/auth/classroom.profile.photos',
  'https://www.googleapis.com/auth/classroom.push-notifications',
  'https://www.googleapis.com/auth/classroom.rosters',
  'https://www.googleapis.com/auth/classroom.rosters.readonly',
  'https://www.googleapis.com/auth/classroom.student-submissions.me.readonly',
  'https://www.googleapis.com/auth/classroom.student-submissions.students.readonly',
  'https://www.googleapis.com/auth/classroom.topics',
  'https://www.googleapis.com/auth/classroom.topics.readonly',
  // Contacts / People
  'https://www.googleapis.com/auth/contacts',
  'https://www.googleapis.com/auth/contacts.other.readonly',
  'https://www.googleapis.com/auth/contacts.readonly',
  'https://www.googleapis.com/auth/directory.readonly',
  'https://www.googleapis.com/auth/user.addresses.read',
  'https://www.googleapis.com/auth/user.birthday.read',
  'https://www.googleapis.com/auth/user.emails.read',
  'https://www.googleapis.com/auth/user.gender.read',
  'https://www.googleapis.com/auth/user.organization.read',
  'https://www.googleapis.com/auth/user.phonenumbers.read',
  // Meet
  'https://www.googleapis.com/auth/meetings.space.created',
  'https://www.googleapis.com/auth/meetings.space.readonly',
  'https://www.googleapis.com/auth/meetings.space.settings',
  // Forms
  'https://www.googleapis.com/auth/forms.body',
  'https://www.googleapis.com/auth/forms.body.readonly',
  'https://www.googleapis.com/auth/forms.responses.readonly',
  // Chat (User OAuth scopes)
  'https://www.googleapis.com/auth/chat.delete',
  'https://www.googleapis.com/auth/chat.memberships',
  'https://www.googleapis.com/auth/chat.memberships.readonly',
  'https://www.googleapis.com/auth/chat.messages',
  'https://www.googleapis.com/auth/chat.messages.create',
  'https://www.googleapis.com/auth/chat.messages.reactions',
  'https://www.googleapis.com/auth/chat.messages.reactions.create',
  'https://www.googleapis.com/auth/chat.messages.reactions.readonly',
  'https://www.googleapis.com/auth/chat.messages.readonly',
  'https://www.googleapis.com/auth/chat.spaces',
  'https://www.googleapis.com/auth/chat.spaces.create',
  'https://www.googleapis.com/auth/chat.spaces.readonly',
  'https://www.googleapis.com/auth/chat.users.readstate',
  'https://www.googleapis.com/auth/chat.users.readstate.readonly',
  'https://www.googleapis.com/auth/chat.users.sections',
  'https://www.googleapis.com/auth/chat.users.sections.readonly',
  'https://www.googleapis.com/auth/chat.users.spacesettings',
  // Slides
  'https://www.googleapis.com/auth/presentations',
  'https://www.googleapis.com/auth/presentations.readonly',
  // Gmail
  'https://mail.google.com/',
  'https://www.googleapis.com/auth/gmail.addons.current.action.compose',
  'https://www.googleapis.com/auth/gmail.addons.current.message.action',
  'https://www.googleapis.com/auth/gmail.addons.current.message.metadata',
  'https://www.googleapis.com/auth/gmail.addons.current.message.readonly',
  'https://www.googleapis.com/auth/gmail.compose',
  'https://www.googleapis.com/auth/gmail.insert',
  'https://www.googleapis.com/auth/gmail.labels',
  'https://www.googleapis.com/auth/gmail.metadata',
  'https://www.googleapis.com/auth/gmail.modify',
  'https://www.googleapis.com/auth/gmail.readonly',
  'https://www.googleapis.com/auth/gmail.send',
  'https://www.googleapis.com/auth/gmail.settings.basic',
  'https://www.googleapis.com/auth/gmail.settings.sharing',
  // Calendar
  'https://www.googleapis.com/auth/calendar',
  'https://www.googleapis.com/auth/calendar.acls',
  'https://www.googleapis.com/auth/calendar.acls.readonly',
  'https://www.googleapis.com/auth/calendar.app.created',
  'https://www.googleapis.com/auth/calendar.calendarlist',
  'https://www.googleapis.com/auth/calendar.calendarlist.readonly',
  'https://www.googleapis.com/auth/calendar.calendars',
  'https://www.googleapis.com/auth/calendar.calendars.readonly',
  'https://www.googleapis.com/auth/calendar.events',
  'https://www.googleapis.com/auth/calendar.events.freebusy',
  'https://www.googleapis.com/auth/calendar.events.owned',
  'https://www.googleapis.com/auth/calendar.events.owned.readonly',
  'https://www.googleapis.com/auth/calendar.events.public.readonly',
  'https://www.googleapis.com/auth/calendar.events.readonly',
  'https://www.googleapis.com/auth/calendar.freebusy',
  'https://www.googleapis.com/auth/calendar.readonly',
  'https://www.googleapis.com/auth/calendar.settings.readonly',
];

// Strictly module-scoped memory cache — never persisted to localStorage or sessionStorage
let cachedWorkspaceToken: string | null = null;
let cachedWorkspaceEmail: string | null = null;

export function getWorkspaceToken(): string | null {
  return cachedWorkspaceToken;
}

export function getWorkspaceAccountEmail(): string | null {
  return cachedWorkspaceEmail;
}

export function clearWorkspaceToken(): void {
  cachedWorkspaceToken = null;
  cachedWorkspaceEmail = null;
}

export async function connectGoogleWorkspace(): Promise<{
  token: string;
  email: string | null;
}> {
  const provider = new GoogleAuthProvider();
  provider.setCustomParameters({ prompt: 'select_account' });
  for (const scope of WORKSPACE_SCOPES) {
    provider.addScope(scope);
  }

  // Always authorize via isolated secondary Firebase Auth app so primary Email/Password or RAINAKSH Admin session is never replaced
  const workspaceAuth = getWorkspaceOAuthAuth();
  try {
    const result = await signInWithPopup(workspaceAuth, provider);
    const credential = GoogleAuthProvider.credentialFromResult(result);
    const token = credential?.accessToken || null;
    if (!token) {
      throw new Error('Google did not return a Workspace access token. Please try again.');
    }
    cachedWorkspaceToken = token;
    cachedWorkspaceEmail = result.user?.email || null;
    return { token, email: cachedWorkspaceEmail };
  } finally {
    await signOut(workspaceAuth).catch(() => undefined);
  }
}

function requireToken(): string {
  if (!cachedWorkspaceToken) {
    throw new Error('Google Workspace is not connected. Click "Authorize Workspace" first.');
  }
  return cachedWorkspaceToken;
}

async function workspaceFetch<T>(url: string, init: RequestInit = {}): Promise<T> {
  const token = requireToken();
  const headers = new Headers(init.headers);
  headers.set('Authorization', `Bearer ${token}`);
  if (init.body && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }

  const res = await fetch(url, { ...init, headers });
  if (res.status === 401 || res.status === 403) {
    if (res.status === 401) {
      clearWorkspaceToken();
    }
    const errText = await res.text().catch(() => '');
    throw new Error(
      `Workspace authorization error (${res.status}). Reconnect Google Workspace and grant required permissions. ${errText.slice(0, 180)}`
    );
  }
  if (!res.ok) {
    const errText = await res.text().catch(() => '');
    throw new Error(`Google Workspace request failed (${res.status}): ${errText.slice(0, 240)}`);
  }
  if (res.status === 204) {
    return {} as T;
  }
  const text = await res.text();
  if (!text) return {} as T;
  return JSON.parse(text) as T;
}

// ======================================================
// GOOGLE DRIVE
// ======================================================
export interface DriveFileSummary {
  id: string;
  name: string;
  mimeType: string;
  modifiedTime?: string;
  webViewLink?: string;
  size?: string;
}

export async function listDriveFiles(pageSize = 20): Promise<DriveFileSummary[]> {
  const params = new URLSearchParams({
    pageSize: String(pageSize),
    orderBy: 'modifiedTime desc',
    fields: 'files(id,name,mimeType,modifiedTime,webViewLink,size)',
    q: 'trashed = false',
  });
  const data = await workspaceFetch<{ files?: DriveFileSummary[] }>(
    `https://www.googleapis.com/drive/v3/files?${params.toString()}`
  );
  return data.files || [];
}

export async function createOrUpdateDriveBackupFile(params: {
  fileName: string;
  content: string;
  mimeType?: string;
}): Promise<DriveFileSummary> {
  const token = requireToken();
  const boundary = `rgs_boundary_${Date.now()}`;
  const metadata = {
    name: params.fileName,
    mimeType: params.mimeType || 'application/json',
  };

  const multipartBody = [
    `--${boundary}`,
    'Content-Type: application/json; charset=UTF-8',
    '',
    JSON.stringify(metadata),
    `--${boundary}`,
    `Content-Type: ${params.mimeType || 'application/json'}`,
    '',
    params.content,
    `--${boundary}--`,
  ].join('\r\n');

  const res = await fetch(
    'https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=id,name,mimeType,modifiedTime,webViewLink',
    {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': `multipart/related; boundary=${boundary}`,
      },
      body: multipartBody,
    }
  );
  if (!res.ok) {
    if (res.status === 401) clearWorkspaceToken();
    const errText = await res.text().catch(() => '');
    throw new Error(`Drive upload failed (${res.status}): ${errText.slice(0, 160)}`);
  }
  return (await res.json()) as DriveFileSummary;
}

export async function deleteDriveFile(fileId: string): Promise<void> {
  await workspaceFetch<Record<string, never>>(
    `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(fileId)}`,
    { method: 'DELETE' }
  );
}

// ======================================================
// GOOGLE SHEETS
// ======================================================
export interface SheetMetadataAndRows {
  spreadsheetId: string;
  title: string;
  firstSheetTitle: string;
  spreadsheetUrl?: string;
  rows: string[][];
}

export async function createRgsStatsSpreadsheet(params: {
  title: string;
  rows: (string | number)[][];
}): Promise<{ spreadsheetId: string; spreadsheetUrl: string; title: string; sheetTitle: string }> {
  const created = await workspaceFetch<{
    spreadsheetId: string;
    spreadsheetUrl: string;
    properties?: { title?: string };
    sheets?: { properties?: { title?: string } }[];
  }>('https://sheets.googleapis.com/v4/spreadsheets', {
    method: 'POST',
    body: JSON.stringify({
      properties: { title: params.title },
      sheets: [{ properties: { title: 'RGS Stats' } }],
    }),
  });

  const firstSheetTitle = created.sheets?.[0]?.properties?.title || 'RGS Stats';
  const encodedRange = encodeURIComponent(`'${firstSheetTitle}'!A1`);
  await workspaceFetch(
    `https://sheets.googleapis.com/v4/spreadsheets/${created.spreadsheetId}/values/${encodedRange}:append?valueInputOption=USER_ENTERED`,
    {
      method: 'POST',
      body: JSON.stringify({ values: params.rows }),
    }
  );

  return {
    spreadsheetId: created.spreadsheetId,
    spreadsheetUrl: created.spreadsheetUrl,
    title: created.properties?.title || params.title,
    sheetTitle: firstSheetTitle,
  };
}

export async function readSpreadsheetMetadataAndValues(
  spreadsheetId: string,
  rangeSuffix = 'A1:T500'
): Promise<SheetMetadataAndRows> {
  const meta = await workspaceFetch<{
    spreadsheetId: string;
    spreadsheetUrl?: string;
    properties?: { title?: string };
    sheets?: { properties?: { title?: string } }[];
  }>(
    `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(spreadsheetId)}?fields=spreadsheetId,spreadsheetUrl,properties.title,sheets.properties.title`
  );

  const firstSheetTitle = meta.sheets?.[0]?.properties?.title || 'Sheet1';
  const range = encodeURIComponent(`'${firstSheetTitle}'!${rangeSuffix}`);
  const valuesRes = await workspaceFetch<{ values?: string[][] }>(
    `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(spreadsheetId)}/values/${range}`
  );

  return {
    spreadsheetId: meta.spreadsheetId,
    title: meta.properties?.title || 'Google Sheet',
    firstSheetTitle,
    spreadsheetUrl: meta.spreadsheetUrl,
    rows: valuesRes.values || [],
  };
}

export async function appendToSpreadsheet(
  spreadsheetId: string,
  rows: (string | number)[][]
): Promise<{ firstSheetTitle: string }> {
  const meta = await readSpreadsheetMetadataAndValues(spreadsheetId, 'A1:B2');
  const encodedRange = encodeURIComponent(`'${meta.firstSheetTitle}'!A1`);
  await workspaceFetch(
    `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(spreadsheetId)}/values/${encodedRange}:append?valueInputOption=USER_ENTERED`,
    {
      method: 'POST',
      body: JSON.stringify({ values: rows }),
    }
  );
  return { firstSheetTitle: meta.firstSheetTitle };
}

export async function updateSpreadsheetRowValues(params: {
  spreadsheetId: string;
  sheetTitle: string;
  rowNumber: number;
  rowValues: (string | number)[];
}): Promise<void> {
  const endCol = String.fromCharCode(64 + Math.max(1, Math.min(26, params.rowValues.length)));
  const range = encodeURIComponent(
    `'${params.sheetTitle}'!A${params.rowNumber}:${endCol}${params.rowNumber}`
  );
  await workspaceFetch(
    `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(params.spreadsheetId)}/values/${range}?valueInputOption=USER_ENTERED`,
    {
      method: 'PUT',
      body: JSON.stringify({ values: [params.rowValues] }),
    }
  );
}

export async function exportUsersToGoogleSheet(params: {
  title: string;
  rows: (string | number)[][];
}): Promise<{ spreadsheetId: string; spreadsheetUrl: string; title: string; sheetTitle: string }> {
  return createRgsStatsSpreadsheet({
    title: params.title,
    rows: params.rows,
  });
}

// ======================================================
// GOOGLE DOCS
// ======================================================
export async function createRgsPortfolioDoc(params: {
  title: string;
  bodyText: string;
}): Promise<{ documentId: string; title: string; documentUrl: string }> {
  const created = await workspaceFetch<{ documentId: string; title: string }>(
    'https://docs.googleapis.com/v1/documents',
    {
      method: 'POST',
      body: JSON.stringify({ title: params.title }),
    }
  );

  if (params.bodyText.trim()) {
    await workspaceFetch(
      `https://docs.googleapis.com/v1/documents/${created.documentId}:batchUpdate`,
      {
        method: 'POST',
        body: JSON.stringify({
          requests: [
            {
              insertText: {
                location: { index: 1 },
                text: params.bodyText,
              },
            },
          ],
        }),
      }
    );
  }

  return {
    documentId: created.documentId,
    title: created.title,
    documentUrl: `https://docs.google.com/document/d/${created.documentId}/edit`,
  };
}

export async function readGoogleDocSummary(
  documentId: string
): Promise<{ documentId: string; title: string; previewText: string }> {
  const doc = await workspaceFetch<{
    documentId: string;
    title: string;
    body?: {
      content?: Array<{
        paragraph?: {
          elements?: Array<{ textRun?: { content?: string } }>;
        };
      }>;
    };
  }>(`https://docs.googleapis.com/v1/documents/${encodeURIComponent(documentId)}`);

  const chunks: string[] = [];
  for (const item of doc.body?.content || []) {
    for (const el of item.paragraph?.elements || []) {
      if (el.textRun?.content) chunks.push(el.textRun.content);
    }
  }
  return {
    documentId: doc.documentId,
    title: doc.title,
    previewText: chunks.join('').slice(0, 1500),
  };
}

// ======================================================
// GOOGLE SLIDES
// ======================================================
export interface PresentationSummary {
  presentationId: string;
  title: string;
  slideCount: number;
  url: string;
}

export async function createRgsPresentation(title: string): Promise<PresentationSummary> {
  const created = await workspaceFetch<{
    presentationId: string;
    title: string;
    slides?: Array<{ objectId: string }>;
  }>('https://slides.googleapis.com/v1/presentations', {
    method: 'POST',
    body: JSON.stringify({ title }),
  });

  const firstSlideId = created.slides?.[0]?.objectId;
  if (firstSlideId) {
    // Attempt to inspect pageElements on first slide cleanly
    try {
      const full = await workspaceFetch<{
        slides?: Array<{
          objectId: string;
          pageElements?: Array<{ objectId: string }>;
        }>;
      }>(`https://slides.googleapis.com/v1/presentations/${encodeURIComponent(created.presentationId)}`);
      const titleBoxId = full.slides?.[0]?.pageElements?.[0]?.objectId;
      if (titleBoxId) {
        await workspaceFetch(
          `https://slides.googleapis.com/v1/presentations/${encodeURIComponent(created.presentationId)}:batchUpdate`,
          {
            method: 'POST',
            body: JSON.stringify({
              requests: [
                {
                  insertText: {
                    objectId: titleBoxId,
                    text: `${title} · RAINAKSH GAMING SYSTEM (RGS)`,
                  },
                },
              ],
            }),
          }
        );
      }
    } catch {
      // Presentation created even if default placeholder box wasn't populated
    }
  }

  return {
    presentationId: created.presentationId,
    title: created.title,
    slideCount: created.slides?.length || 1,
    url: `https://docs.google.com/presentation/d/${created.presentationId}/edit`,
  };
}

export async function readPresentationSummary(presentationId: string): Promise<PresentationSummary> {
  const data = await workspaceFetch<{
    presentationId: string;
    title: string;
    slides?: Array<{ objectId: string }>;
  }>(`https://slides.googleapis.com/v1/presentations/${encodeURIComponent(presentationId.trim())}`);

  return {
    presentationId: data.presentationId,
    title: data.title,
    slideCount: data.slides?.length || 0,
    url: `https://docs.google.com/presentation/d/${data.presentationId}/edit`,
  };
}

// ======================================================
// GOOGLE TASKS
// ======================================================
export interface GoogleTaskListSummary {
  id: string;
  title: string;
}

export interface GoogleTaskItem {
  id: string;
  title: string;
  notes?: string;
  status: 'needsAction' | 'completed';
  due?: string;
}

export async function listGoogleTaskLists(): Promise<GoogleTaskListSummary[]> {
  const data = await workspaceFetch<{ items?: GoogleTaskListSummary[] }>(
    'https://tasks.googleapis.com/tasks/v1/users/@me/lists'
  );
  return data.items || [];
}

export async function listGoogleTasks(taskListId = '@default'): Promise<GoogleTaskItem[]> {
  const data = await workspaceFetch<{ items?: GoogleTaskItem[] }>(
    `https://tasks.googleapis.com/tasks/v1/lists/${encodeURIComponent(taskListId)}/tasks?showCompleted=true&maxResults=30`
  );
  return data.items || [];
}

export async function createGoogleTask(params: {
  taskListId?: string;
  title: string;
  notes?: string;
}): Promise<GoogleTaskItem> {
  const listId = params.taskListId || '@default';
  return await workspaceFetch<GoogleTaskItem>(
    `https://tasks.googleapis.com/tasks/v1/lists/${encodeURIComponent(listId)}/tasks`,
    {
      method: 'POST',
      body: JSON.stringify({
        title: params.title.trim(),
        notes: params.notes?.trim() || undefined,
      }),
    }
  );
}

export async function toggleGoogleTaskStatus(params: {
  taskListId: string;
  taskId: string;
  completed: boolean;
}): Promise<GoogleTaskItem> {
  return await workspaceFetch<GoogleTaskItem>(
    `https://tasks.googleapis.com/tasks/v1/lists/${encodeURIComponent(params.taskListId)}/tasks/${encodeURIComponent(params.taskId)}`,
    {
      method: 'PATCH',
      body: JSON.stringify({
        status: params.completed ? 'completed' : 'needsAction',
      }),
    }
  );
}

export async function deleteGoogleTask(taskListId: string, taskId: string): Promise<void> {
  await workspaceFetch<Record<string, never>>(
    `https://tasks.googleapis.com/tasks/v1/lists/${encodeURIComponent(taskListId)}/tasks/${encodeURIComponent(taskId)}`,
    { method: 'DELETE' }
  );
}

// ======================================================
// GOOGLE MEET
// ======================================================
export interface MeetSpaceSummary {
  name: string;
  meetingUri: string;
  meetingCode: string;
}

export async function createGoogleMeetSpace(): Promise<MeetSpaceSummary> {
  const data = await workspaceFetch<{
    name: string;
    meetingUri?: string;
    meetingCode?: string;
  }>('https://meet.googleapis.com/v2/spaces', {
    method: 'POST',
    body: JSON.stringify({}),
  });
  return {
    name: data.name,
    meetingUri: data.meetingUri || '',
    meetingCode: data.meetingCode || '',
  };
}

// ======================================================
// GOOGLE FORMS
// ======================================================
export interface GoogleFormSummary {
  formId: string;
  title: string;
  responderUri?: string;
  questionCount: number;
  responseCount?: number;
}

export async function createRgsFeedbackForm(title: string): Promise<GoogleFormSummary> {
  const created = await workspaceFetch<{
    formId: string;
    info?: { title?: string };
    responderUri?: string;
    items?: unknown[];
  }>('https://forms.googleapis.com/v1/forms', {
    method: 'POST',
    body: JSON.stringify({
      info: {
        title: title.trim(),
        documentTitle: title.trim(),
      },
    }),
  });

  // Add a starter tournament rating question
  try {
    await workspaceFetch(
      `https://forms.googleapis.com/v1/forms/${encodeURIComponent(created.formId)}:batchUpdate`,
      {
        method: 'POST',
        body: JSON.stringify({
          requests: [
            {
              createItem: {
                item: {
                  title: 'Rate tonight’s RGS Party & Voice Room experience (1-5)',
                  questionItem: {
                    question: {
                      required: true,
                      choiceQuestion: {
                        type: 'RADIO',
                        options: [
                          { value: '5 - Legendary' },
                          { value: '4 - Great' },
                          { value: '3 - Good' },
                          { value: '2 - Fair' },
                          { value: '1 - Needs Work' },
                        ],
                      },
                    },
                  },
                },
                location: { index: 0 },
              },
            },
          ],
        }),
      }
    );
  } catch {
    // Base form still created cleanly
  }

  return {
    formId: created.formId,
    title: created.info?.title || title,
    responderUri: created.responderUri,
    questionCount: 1,
  };
}

export async function readGoogleFormSummary(formId: string): Promise<GoogleFormSummary> {
  const safeId = encodeURIComponent(formId.trim());
  const data = await workspaceFetch<{
    formId: string;
    info?: { title?: string };
    responderUri?: string;
    items?: unknown[];
  }>(`https://forms.googleapis.com/v1/forms/${safeId}`);

  let responseCount = 0;
  try {
    const resp = await workspaceFetch<{ responses?: unknown[] }>(
      `https://forms.googleapis.com/v1/forms/${safeId}/responses`
    );
    responseCount = resp.responses?.length || 0;
  } catch {
    responseCount = 0;
  }

  return {
    formId: data.formId,
    title: data.info?.title || 'Google Form',
    responderUri: data.responderUri,
    questionCount: data.items?.length || 0,
    responseCount,
  };
}

// ======================================================
// GOOGLE CONTACTS / PEOPLE API
// ======================================================
export interface GoogleContactSummary {
  resourceName: string;
  displayName: string;
  email?: string;
  phone?: string;
  photoUrl?: string;
}

export async function getMyGoogleProfile(): Promise<{
  displayName: string;
  email: string;
  photoUrl?: string;
}> {
  const data = await workspaceFetch<{
    names?: Array<{ displayName?: string }>;
    emailAddresses?: Array<{ value?: string }>;
    photos?: Array<{ url?: string }>;
  }>('https://people.googleapis.com/v1/people/me?personFields=names,emailAddresses,photos');
  return {
    displayName: data.names?.[0]?.displayName || 'Google User',
    email: data.emailAddresses?.[0]?.value || '',
    photoUrl: data.photos?.[0]?.url,
  };
}

export async function listGoogleContacts(pageSize = 25): Promise<GoogleContactSummary[]> {
  const data = await workspaceFetch<{
    connections?: Array<{
      resourceName: string;
      names?: Array<{ displayName?: string }>;
      emailAddresses?: Array<{ value?: string }>;
      phoneNumbers?: Array<{ value?: string }>;
      photos?: Array<{ url?: string }>;
    }>;
  }>(
    `https://people.googleapis.com/v1/people/me/connections?personFields=names,emailAddresses,phoneNumbers,photos&pageSize=${pageSize}`
  );

  return (data.connections || []).map((c) => ({
    resourceName: c.resourceName,
    displayName: c.names?.[0]?.displayName || c.emailAddresses?.[0]?.value || 'Unnamed Contact',
    email: c.emailAddresses?.[0]?.value,
    phone: c.phoneNumbers?.[0]?.value,
    photoUrl: c.photos?.[0]?.url,
  }));
}

export async function createGoogleContact(params: {
  givenName: string;
  familyName?: string;
  email?: string;
  phone?: string;
}): Promise<GoogleContactSummary> {
  const created = await workspaceFetch<{
    resourceName: string;
    names?: Array<{ displayName?: string }>;
    emailAddresses?: Array<{ value?: string }>;
    phoneNumbers?: Array<{ value?: string }>;
  }>('https://people.googleapis.com/v1/people:createContact', {
    method: 'POST',
    body: JSON.stringify({
      names: [{ givenName: params.givenName.trim(), familyName: params.familyName?.trim() || '' }],
      emailAddresses: params.email?.trim() ? [{ value: params.email.trim() }] : undefined,
      phoneNumbers: params.phone?.trim() ? [{ value: params.phone.trim() }] : undefined,
    }),
  });
  return {
    resourceName: created.resourceName,
    displayName: created.names?.[0]?.displayName || params.givenName,
    email: created.emailAddresses?.[0]?.value,
    phone: created.phoneNumbers?.[0]?.value,
  };
}

export async function deleteGoogleContact(resourceName: string): Promise<void> {
  await workspaceFetch<Record<string, never>>(
    `https://people.googleapis.com/v1/${resourceName}:deleteContact`,
    { method: 'DELETE' }
  );
}

// ======================================================
// GOOGLE CLASSROOM
// ======================================================
export interface ClassroomCourseSummary {
  id: string;
  name: string;
  section?: string;
  courseState?: string;
  alternateLink?: string;
}

export interface ClassroomCourseWorkSummary {
  id: string;
  title: string;
  state?: string;
  alternateLink?: string;
}

export async function listClassroomCourses(): Promise<ClassroomCourseSummary[]> {
  const data = await workspaceFetch<{ courses?: ClassroomCourseSummary[] }>(
    'https://classroom.googleapis.com/v1/courses?pageSize=20'
  );
  return data.courses || [];
}

export async function listClassroomCourseWork(courseId: string): Promise<ClassroomCourseWorkSummary[]> {
  const data = await workspaceFetch<{ courseWork?: ClassroomCourseWorkSummary[] }>(
    `https://classroom.googleapis.com/v1/courses/${encodeURIComponent(courseId)}/courseWork?pageSize=15`
  );
  return data.courseWork || [];
}

// ======================================================
// GOOGLE CHAT
// ======================================================
export interface GoogleChatSpaceSummary {
  name: string;
  displayName?: string;
  spaceType?: string;
}

export async function listGoogleChatSpaces(): Promise<GoogleChatSpaceSummary[]> {
  const data = await workspaceFetch<{ spaces?: GoogleChatSpaceSummary[] }>(
    'https://chat.googleapis.com/v1/spaces?pageSize=20'
  );
  return data.spaces || [];
}

export async function sendGoogleChatMessage(spaceName: string, text: string): Promise<void> {
  const cleanSpace = spaceName.startsWith('spaces/') ? spaceName : `spaces/${spaceName}`;
  await workspaceFetch(`https://chat.googleapis.com/v1/${cleanSpace}/messages`, {
    method: 'POST',
    body: JSON.stringify({ text: text.trim() }),
  });
}

// ======================================================
// GMAIL
// ======================================================
export interface GmailMessageSummary {
  id: string;
  subject: string;
  from: string;
  snippet: string;
  date?: string;
}

export async function listGmailMessages(maxResults = 12): Promise<GmailMessageSummary[]> {
  const listData = await workspaceFetch<{ messages?: Array<{ id: string }> }>(
    `https://gmail.googleapis.com/gmail/v1/users/me/messages?maxResults=${maxResults}`
  );
  const items = listData.messages || [];
  const details = await Promise.all(
    items.slice(0, maxResults).map(async (m) => {
      const msg = await workspaceFetch<{
        id: string;
        snippet?: string;
        payload?: { headers?: Array<{ name: string; value: string }> };
      }>(
        `https://gmail.googleapis.com/gmail/v1/users/me/messages/${encodeURIComponent(m.id)}?format=metadata&metadataHeaders=Subject&metadataHeaders=From&metadataHeaders=Date`
      );
      const headers = msg.payload?.headers || [];
      const findH = (name: string) =>
        headers.find((h) => h.name.toLowerCase() === name.toLowerCase())?.value || '';
      return {
        id: msg.id,
        subject: findH('Subject') || '(No subject)',
        from: findH('From') || 'Unknown sender',
        date: findH('Date'),
        snippet: msg.snippet || '',
      };
    })
  );
  return details;
}

export async function sendGmailMessage(params: {
  to: string;
  subject: string;
  body: string;
}): Promise<{ id: string }> {
  const rawEmail = [
    `To: ${params.to.trim()}`,
    `Subject: ${params.subject.trim()}`,
    'Content-Type: text/plain; charset="UTF-8"',
    '',
    params.body.trim(),
  ].join('\r\n');

  const bytes = new TextEncoder().encode(rawEmail);
  let binary = '';
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  const encoded = btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');

  return await workspaceFetch<{ id: string }>(
    'https://gmail.googleapis.com/gmail/v1/users/me/messages/send',
    {
      method: 'POST',
      body: JSON.stringify({ raw: encoded }),
    }
  );
}

export async function trashGmailMessage(messageId: string): Promise<void> {
  await workspaceFetch(
    `https://gmail.googleapis.com/gmail/v1/users/me/messages/${encodeURIComponent(messageId)}/trash`,
    { method: 'POST' }
  );
}

// ======================================================
// GOOGLE CALENDAR
// ======================================================
export interface CalendarEventSummary {
  id: string;
  summary: string;
  start: string;
  end?: string;
  htmlLink?: string;
  description?: string;
}

export async function listCalendarEvents(maxResults = 15): Promise<CalendarEventSummary[]> {
  const nowIso = encodeURIComponent(new Date().toISOString());
  const data = await workspaceFetch<{
    items?: Array<{
      id: string;
      summary?: string;
      description?: string;
      htmlLink?: string;
      start?: { dateTime?: string; date?: string };
      end?: { dateTime?: string; date?: string };
    }>;
  }>(
    `https://www.googleapis.com/calendar/v3/calendars/primary/events?timeMin=${nowIso}&singleEvents=true&orderBy=startTime&maxResults=${maxResults}`
  );

  return (data.items || []).map((ev) => ({
    id: ev.id,
    summary: ev.summary || '(Untitled Event)',
    start: ev.start?.dateTime || ev.start?.date || '',
    end: ev.end?.dateTime || ev.end?.date || '',
    htmlLink: ev.htmlLink,
    description: ev.description,
  }));
}

export async function createCalendarEvent(params: {
  summary: string;
  description?: string;
  startIso: string;
  durationMinutes?: number;
}): Promise<CalendarEventSummary> {
  const startDate = new Date(params.startIso);
  const endDate = new Date(startDate.getTime() + (params.durationMinutes || 60) * 60 * 1000);
  const created = await workspaceFetch<{
    id: string;
    summary?: string;
    description?: string;
    htmlLink?: string;
    start?: { dateTime?: string };
    end?: { dateTime?: string };
  }>('https://www.googleapis.com/calendar/v3/calendars/primary/events', {
    method: 'POST',
    body: JSON.stringify({
      summary: params.summary.trim(),
      description: params.description?.trim() || undefined,
      start: { dateTime: startDate.toISOString() },
      end: { dateTime: endDate.toISOString() },
    }),
  });
  return {
    id: created.id,
    summary: created.summary || params.summary,
    start: created.start?.dateTime || startDate.toISOString(),
    end: created.end?.dateTime || endDate.toISOString(),
    htmlLink: created.htmlLink,
    description: created.description,
  };
}

export async function deleteCalendarEvent(eventId: string): Promise<void> {
  await workspaceFetch<Record<string, never>>(
    `https://www.googleapis.com/calendar/v3/calendars/primary/events/${encodeURIComponent(eventId)}`,
    { method: 'DELETE' }
  );
}

// ======================================================
// GOOGLE PICKER (NO DEVELOPER KEY; USES ancestorOrigins)
// ======================================================
interface PickerDoc {
  id: string;
  name: string;
  mimeType: string;
  url?: string;
}

declare global {
  interface Window {
    gapi?: {
      load: (api: string, opts: { callback: () => void; onerror?: () => void }) => void;
    };
    google?: {
      picker?: {
        Action: { PICKED: string; CANCEL: string };
        ViewId: { DOCS: string; SPREADSHEETS: string; DOCUMENTS: string };
        DocsView: new (viewId?: string) => {
          setIncludeFolders: (v: boolean) => unknown;
          setSelectFolderEnabled: (v: boolean) => unknown;
        };
        PickerBuilder: new () => {
          setOAuthToken: (token: string) => unknown;
          setOrigin: (origin: string) => unknown;
          addView: (view: unknown) => unknown;
          setTitle: (title: string) => unknown;
          setCallback: (cb: (data: { action: string; docs?: PickerDoc[] }) => void) => unknown;
          build: () => { setVisible: (visible: boolean) => void };
        };
      };
    };
  }
}

let gapiLoaderPromise: Promise<void> | null = null;

function loadGooglePickerApi(): Promise<void> {
  if (window.google?.picker) return Promise.resolve();
  if (gapiLoaderPromise) return gapiLoaderPromise;

  gapiLoaderPromise = new Promise((resolve, reject) => {
    const existing = document.querySelector('script[src="https://apis.google.com/js/api.js"]');
    const initPicker = () => {
      if (!window.gapi) {
        reject(new Error('Google API loader unavailable.'));
        return;
      }
      window.gapi.load('picker', {
        callback: () => resolve(),
        onerror: () => reject(new Error('Failed to load Google Picker library.')),
      });
    };

    if (existing) {
      if (window.gapi) initPicker();
      else existing.addEventListener('load', initPicker, { once: true });
      return;
    }

    const script = document.createElement('script');
    script.src = 'https://apis.google.com/js/api.js';
    script.async = true;
    script.defer = true;
    script.onload = initPicker;
    script.onerror = () => reject(new Error('Could not load https://apis.google.com/js/api.js'));
    document.head.appendChild(script);
  });

  return gapiLoaderPromise;
}

export async function openGooglePicker(): Promise<PickerDoc | null> {
  const token = requireToken();
  await loadGooglePickerApi();

  const pickerNs = window.google?.picker;
  if (!pickerNs) {
    throw new Error('Google Picker failed to initialize.');
  }

  const origin =
    window.location.ancestorOrigins && window.location.ancestorOrigins.length > 0
      ? window.location.ancestorOrigins[window.location.ancestorOrigins.length - 1]
      : window.location.origin;

  return new Promise((resolve) => {
    const docsView = new pickerNs.DocsView(pickerNs.ViewId.DOCS);
    docsView.setIncludeFolders(true);

    const builder = new pickerNs.PickerBuilder();
    builder.setOAuthToken(token);
    builder.setOrigin(origin);
    builder.addView(docsView);
    builder.setTitle('Select a Google Drive, Sheet, Doc, Slide, or Form file');
    builder.setCallback((data) => {
      if (data.action === pickerNs.Action.PICKED && data.docs && data.docs.length > 0) {
        resolve(data.docs[0]);
      } else if (data.action === pickerNs.Action.CANCEL) {
        resolve(null);
      }
    });
    const picker = builder.build();
    picker.setVisible(true);
  });
}
