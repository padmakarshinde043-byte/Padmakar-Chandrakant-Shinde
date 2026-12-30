# Kendrapramukh Monthly Diary (केंद्रप्रमुख मासिक दैनंदिनी) — Android Integration Blueprint

> **Purpose of this Document:** Upload this file into your target **Android AI Studio** project and instruct the AI agent:
> *"Implement the Kendrapramukh Monthly Diary module into this Android app strictly following `KENDRA_DIARY_ANDROID_BLUEPRINT.md`."*

---

## 1. Strict Scope & Integration Rules

1. **Standalone Feature Only (What to Exclude):**
   - Implement **ONLY** the **Kendrapramukh Monthly Diary (`समूह साधन केंद्र समन्वयक मासिक दैनंदिनी`)** module and connect it to an entry point inside the existing Android app's navigation/dashboard.
   - **DO NOT** create or copy any "Suvidha Kendra Hub" wrapper, public homepage promotional banners, green quick-links, membership registration/ID-card systems, or external portal branding.

2. **Schools Integration — ZERO UDISE Code Exposure Rule (CRITICAL):**
   - The target Android app already contains a list/table of schools that includes **UDISE codes**.
   - **NEVER display, print, store inside diary entries, include in dropdown labels, export to CSV/PDF, or reference UDISE codes anywhere in the Diary UI or outputs.**
   - Extract **ONLY the cleaned school names list** (`List<String>`) from the existing app's school records (deduplicated, trimmed, max 140 chars per name, preserving original order).

3. **Officer Profile Auto-Prefill + Missing-Field Fallback:**
   - The target Android app may already store officer profile fields (`name`, `mobile`, `email`, `kendraName`, `taluka`, `district`, `panchayatSamiti`, `zillaParishad`) and the center's schools list.
   - **Auto-Prefill Priority:** When opening the Diary module for the first time, automatically read any available fields from the current signed-in user/profile + existing schools list:
     - `kendraPramukhName` (from existing user name if available)
     - `mobile` (from existing 10-digit mobile if available)
     - `email` (from existing user email if available — used for account linkage/reference if needed; optional fallback input if missing)
     - `kendraName`, `taluka`, `district` (from existing profile if available)
     - `panchayatSamiti` (use existing value, or auto-suggest `"पंचायत समिती $taluka"` when `taluka` is known)
     - `zillaParishad` (use existing value, or auto-suggest `"जिल्हा परिषद $district"` when `district` is known)
     - `schools` (**ONLY school names** imported from the existing app's schools table — no UDISE codes)
   - **Conditional Setup Screen / Edit Mode:**
     - If **all required fields** (`kendraPramukhName`, 10-digit `mobile`, `kendraName`, `taluka`, `district`, `panchayatSamiti`, `zillaParishad`, and at least 1 school name) are already available from the host app, open the Diary directly (no forced empty form!).
     - If **any** of those fields (including `mobile` or `email` if required by the host app, or `schools`) are missing/empty, open the **"केंद्र व शाळा माहिती नोंदणी"** (Profile & Schools Setup) screen pre-filled with whatever values exist, highlighting/allowing input for only the missing or editable items.
     - Always provide a **"केंद्र व शाळा यादी बदला"** button in the Diary header so the user can edit officer details, update missing mobile/email, add extra schools, reorder schools (Move Up / Move Down), edit names, or delete entries at any time.

---

## 2. SQL Database Architecture (Minimal Reads/Writes & Zero Background Sync)

To prevent excessive SQL reads/writes, battery drain, or unnecessary background network traffic, follow a **Single-Row-Per-Month Document Pattern** with **Explicit User-Triggered Sync**:

### 2.1 SQL Table Schema (Adapt to the host app's Room/SQLite + Remote SQL/Cloud SQL engine)

1. **Table `kendra_diary_profiles`**
   - `user_key` (`VARCHAR(120)` / `TEXT PRIMARY KEY` — normalized 10-digit mobile or user ID/email from host auth)
   - `mobile` (`VARCHAR(20)`)
   - `email` (`VARCHAR(160)` `NULL`)
   - `kendra_name` (`VARCHAR(180)`)
   - `profile_json` (`LONGTEXT` / `TEXT NOT NULL` — JSON of `KendraSetupProfile` containing officer details + ordered `schools: List<String>` WITHOUT UDISE codes)
   - `updated_at` (`VARCHAR(40)` / ISO-8601 UTC timestamp)

2. **Table `kendra_diaries`**
   - `id` (`VARCHAR(160)` `PRIMARY KEY` — deterministic key `${userKey}_${year}_${monthIndex}`, e.g. `9876543210_2026_11`)
   - `user_key` (`VARCHAR(120)` `NOT NULL`)
   - `diary_year` (`INT NOT NULL`)
   - `diary_month` (`INT NOT NULL` — `0` to `11`)
   - `diary_json` (`LONGTEXT` / `TEXT NOT NULL` — single JSON payload containing the entire month's 28–31 `DiaryDayRecord` entries)
   - `updated_at` (`VARCHAR(40)` / ISO-8601 UTC timestamp)
   - `UNIQUE INDEX idx_kendra_diary_user_ym (user_key, diary_year, diary_month)`

### 2.2 Read/Write Optimization & Zero-Background Rules (MANDATORY)

- **1 Row = 1 Whole Month:** NEVER create 31 separate daily SQL rows or separate morning/afternoon session rows that cause 30–60 SQL queries per open/save. Store all days of a selected `(year, monthIndex)` in one single JSON row.
- **No Auto-Save on Every Keystroke / No Background Polling:**
  - Keep active edits in ViewModel state + fast local device cache (local SQLite/Room or SharedPreferences/DataStore) so editing is instant and works offline.
  - **DO NOT** run background `WorkManager` jobs, periodic timers, WebSocket listeners, or keystroke-debounced remote SQL writes.
  - Remote SQL **`UPSERT`** (`INSERT ... ON DUPLICATE KEY UPDATE` / `ON CONFLICT DO UPDATE`) happens **ONLY** when the user explicitly taps **"Save"** (or saves the Profile Setup form). That triggers **at most 1 SQL write**.
- **On-Demand Reads Only:**
  - On screen launch or month change, read instantaneously from local cache if present; fetch from remote SQL **only once** if local cache is empty for that `(userKey, year, monthIndex)` OR when the user explicitly taps the **"शाळांची नावे व दैनंदिनी रिफ्रेश करा"** (Refresh) button.
  - When syncing/refreshing, compare ISO `updatedAt` timestamps (`mergeByUpdatedAt`) so newer unsaved local edits are never silently overwritten by older server data.

---

## 3. Exact Data Models & Constants (Marathi Strings Must Match Verbatim)

```kotlin
val MARATHI_MONTHS = listOf(
    "जानेवारी", "फेब्रुवारी", "मार्च", "एप्रिल", "मे", "जून",
    "जुलै", "ऑगस्ट", "सप्टेंबर", "ऑक्टोबर", "नोव्हेंबर", "डिसेंबर"
)

// Index 0 = Sunday (matches Calendar.SUNDAY - 1 or DayOfWeek mapping carefully!)
val MARATHI_DAYS = listOf(
    "रविवार", "सोमवार", "मंगळवार", "बुधवार", "गुरुवार", "शुक्रवार", "शनिवार"
)

val WORK_TYPE_OPTIONS = listOf(
    "नियोजित शाळा भेट",
    "आकस्मिक शाळा भेट",
    "केंद्रस्तरीय आढावा / बैठक",
    "प्रशासकीय व शालेय अभिलेख तपासणी",
    "अध्ययन स्तर व गुणवत्ता तपासणी"
)

val YEAR_OPTIONS = (2024..2032).toList()

data class KendraSetupProfile(
    val kendraPramukhName: String,
    val mobile: String,              // 10-digit normalized ASCII digits
    val email: String = "",          // Auto-prefilled from host app if available; editable fallback
    val kendraName: String,
    val taluka: String,
    val district: String,
    val panchayatSamiti: String,
    val zillaParishad: String,
    val schools: List<String>,       // Ordered school names ONLY (no UDISE codes)
    val updatedAt: String            // ISO-8601 UTC timestamp
)

data class DiarySessionEntry(
    val school: String = "",         // Selected dropdown value, "__manual__", or ""
    val text: String = "",           // Displayed/printed text (copied from dropdown or manually edited)
    val workType: String = "",       // Selected preset from WORK_TYPE_OPTIONS, "__manual__", or ""
    val workText: String = ""        // Displayed/printed work detail text
)

data class DiaryDayRecord(
    val daynum: Int,                 // 1..31
    val dateLabel: String,           // e.g. "1 जानेवारी"
    val dayName: String,             // e.g. "गुरुवार"
    val isSunday: Boolean,
    val isHoliday: Boolean,
    val holidayReason: String = "",
    val isSplit: Boolean = false,    // false = Full Day ("पूर्ण"), true = Morning/Afternoon ("सकाळ/दुपार")
    val plannedMorning: DiarySessionEntry = DiarySessionEntry(),
    val plannedAfternoon: DiarySessionEntry = DiarySessionEntry(),
    val actualOverridden: Boolean = false,
    val actualIsHoliday: Boolean? = null,
    val actualHolidayReason: String? = null,
    val actualIsSplit: Boolean? = null,
    val actualMorning: DiarySessionEntry = DiarySessionEntry(),
    val actualAfternoon: DiarySessionEntry = DiarySessionEntry()
)

data class StoredMonthDiary(
    val year: Int,
    val monthIndex: Int,             // 0..11
    val monthName: String,
    val updatedAt: String,
    val records: List<DiaryDayRecord>
)
```

---

## 4. Exact Business Logic & Auto-Sync Rules

### 4.1 School Name Sanitization & Dropdown Construction
1. **`sanitizeSchoolsList(rawList)`**:
   - Trim whitespace, collapse multiple spaces to one, max length `140`, remove blanks, deduplicate case-insensitively, cap at 100 schools.
   - Strip any accidental leading numeric list prefixes (`1.`, `1)`, `1-`) during bulk import (`parseBulkSchoolsText` splits on newline or comma).
   - **UDISE Protection:** When importing from the host app's school objects (`school.name`, `school.udise`), read **strictly `school.name`**. Do not concatenate or append `school.udise`.
2. **`buildAllDropdownSchools(setup)`**:
   - Start with `sanitizeSchoolsList(setup.schools)`.
   - Append `"समूह साधन केंद्र ${setup.kendraName.trim()}"` (if `kendraName` non-blank).
   - Append `"गटशिक्षणाधिकारी कार्यालय ${setup.taluka.trim()}"` (if `taluka` non-blank).
   - Deduplicate while keeping order.
   - In every school dropdown UI, always include `"-- शाळा निवडा --"` (value `""`) at top and `"इतर (मॅन्युअल टाइप करा)"` (value `"__manual__"`) at bottom.

### 4.2 Initial Month Generation (`buildInitialMonthDiary(year, monthIndex, schools)`)
- Determine total calendar days in `(year, monthIndex)` (`28`, `29`, `30`, or `31`).
- Maintain `workingDayIndex = 0`.
- For `day` from `1` to `totalDays`:
  - `dateLabel = "$day ${MARATHI_MONTHS[monthIndex]}"`, `dayName = MARATHI_DAYS[dayOfWeekIndex]`.
  - **If Sunday:**
    - `isSunday = true`, `isHoliday = true`, `holidayReason = "सार्वजनिक सुट्टी (रविवार)"`, `isSplit = false`.
    - `plannedMorning`, `plannedAfternoon`, `actualMorning`, `actualAfternoon` are all empty `DiarySessionEntry()`.
    - Do NOT increment `workingDayIndex`.
  - **If Non-Sunday Working Day:**
    - Assign `autoSchool = if (workingDayIndex < schools.size) schools[workingDayIndex] else ""`.
    - Increment `workingDayIndex`.
    - If `autoSchool.isNotEmpty()`:
      - `plannedMorning = DiarySessionEntry(school = autoSchool, text = autoSchool, workType = "नियोजित शाळा भेट", workText = "नियोजित शाळा भेट")`
    - Else leave `plannedMorning` empty (`""`) so user can select from dropdown later.
    - Initialize `actualMorning = plannedMorning.copy()`, `actualOverridden = false`.

### 4.3 Redistribute Planned Schools (`redistributePlannedSchools` — "शाळा क्रम पुन्हा भरा")
- Loop through existing `records` of the month with `workingDayIndex = 0`:
  - If `rec.isSunday || rec.isHoliday`, leave the record untouched (preserves user-marked holidays!).
  - Otherwise pick `autoSchool = schools.getOrNull(workingDayIndex) ?: ""`, increment `workingDayIndex`.
  - Update `plannedMorning` (`school = autoSchool`, `text = autoSchool`, preserving `workType`/`workText` or defaulting to `"नियोजित शाळा भेट"` when `autoSchool` is present).
  - If `!rec.actualOverridden`, copy updated `plannedMorning` into `actualMorning`; if `rec.actualOverridden == true`, preserve the custom Actual entry!

### 4.4 Planned ↔ Actual Smart Sync & Override Resolution
1. **`resolveEffectiveActualForDay(rec)`**:
   - If `!rec.actualOverridden`, return `isHoliday = rec.isHoliday`, `holidayReason = rec.holidayReason`, `isSplit = rec.isSplit`, `morning = rec.plannedMorning`, `afternoon = rec.plannedAfternoon`.
   - If `rec.actualOverridden`, return `isHoliday = rec.actualIsHoliday ?: rec.isHoliday`, `holidayReason = rec.actualHolidayReason ?: rec.holidayReason`, `isSplit = rec.actualIsSplit ?: rec.isSplit`, `morning = rec.actualMorning`, `afternoon = rec.actualAfternoon`.
2. **`updatePlannedDayRecord(rec, transform)`**:
   - Update `planned*` fields (`isHoliday`, `holidayReason`, `isSplit`, `plannedMorning`, `plannedAfternoon`).
   - If `!updated.actualOverridden`, immediately mirror those changes into `actualIsHoliday`, `actualHolidayReason`, `actualIsSplit`, `actualMorning`, `actualAfternoon`.
3. **`updateActualDayRecord(rec, transformEffective)`**:
   - Resolve current effective Actual view, apply changes, set `actualOverridden = true`, and write ONLY to `actual*` fields. Never alter `planned*` fields.
4. **`resetActualDayToPlanned(rec)` ("नियोजितप्रमाणे करा")**:
   - Set `actualOverridden = false` and reset all `actual*` fields back to match `planned*`.

### 4.5 Administrative Label Formatter (`formatAdminBodyWithParent`)
- Used in the PDF header for Panchayat Samiti & Zilla Parishad so parent names don't repeat twice:
  - Example: if `panchayatSamiti == "पंचायत समिती चांदवड"` and `taluka == "चांदवड"`, return `"पंचायत समिती चांदवड"` (do NOT produce `"पंचायत समिती चांदवड (चांदवड)"`).
  - If `primary` does NOT contain `parent` (case-insensitive), return `"$primary ($parent)"`.

---

## 5. Android UI Design & Interactive Screens

### 5.1 Setup / Profile & Schools Screen (`KendraSetupScreen`)
- Shown automatically only if required officer/school info is missing, OR when user clicks **"केंद्र व शाळा यादी बदला (N)"**.
- **Pre-filled & Editable Fields:**
  1. केंद्रप्रमुखाचे संपूर्ण नाव *
  2. मोबाईल क्रमांक * (10-digit numeric input; auto-prefilled from host app if present)
  3. ईमेल आयडी (ऐच्छिक / आवश्यक असल्यास — auto-prefilled from host app if present; show input to fill if blank)
  4. केंद्राचे नाव *
  5. तालुका *
  6. जिल्हा * (on change, auto-update `zillaParishad` to `"जिल्हा परिषद <district>"` if blank or default)
  7. पंचायत समिती * (default `"पंचायत समिती <taluka>"`)
  8. जिल्हा परिषद * (default `"जिल्हा परिषद <district>"`)
- **Ordered Schools List Manager (Names Only — NO UDISE):**
  - Displays `"आधीपासून उपलब्ध शाळांची नावे"` imported from the host app (without UDISE codes), plus controls:
    - Single school input + **"शाळा जोडा"** button
    - **"एकत्र अनेक शाळा पेस्ट करा (Bulk Add)"** collapsible box (paste newline/comma-separated names)
    - Reorder arrows (**↑ Up / ↓ Down**), inline name editing, and delete button per school row
    - Button **"माहिती सेव्ह करा आणि दैनंदिनी उघडा"** (saves to local cache + 1 SQL upsert in `kendra_diary_profiles`).

### 5.2 Main Diary Screen (`KendraDainandiniScreen`)
- **Top Header Bar:**
  - Title: `"समूह साधन केंद्र समन्वयक मासिक दैनंदिनी"`
  - Subtitle: `"केंद्र: <kendraName> · माहे <MonthName> <Year>"`
  - Action buttons:
    - **"शाळांची नावे रिफ्रेश करा"** (manual on-demand sync button — zero auto-polling)
    - **"केंद्र व शाळा यादी बदला (N)"**
- **Compact Metadata Summary Card:**
  - Month dropdown (`जानेवारी`–`डिसेंबर`) & Year dropdown (`2024`–`2032`)
  - Displays: केंद्राचे नाव, पंचायत समिती, तालुका, केंद्रप्रमुख, मोबाईल क्र., (ईमेल असल्यास), जिल्हा, जिल्हा परिषद
- **Two Primary Tabs (`TabRow`):**
  1. **`1. नियोजित शाळा भेटी`** (Sky/Blue theme badge: `पृष्ठ 1-2`)
  2. **`2. प्रत्यक्ष शाळा भेटी`** (Emerald Green theme badge: shows `पृष्ठ 3-4`, OR `<overriddenCount> बदल` when `overriddenCount > 0`)
- **Contextual Help Banner + Action Toolbar:**
  - Prominent Green **`Save`** button (also repeated cleanly at bottom bar) -> persists month JSON to local SQLite/cache + 1 remote SQL upsert, displaying clear status toast (`"डेटा यशस्वीरीत्या Save झाला!"` / offline indicator if network unavailable).
  - **`शाळा क्रम पुन्हा भरा`** button (visible on Planned tab only).
  - **`4 पानांची PDF डाऊनलोड करा (B&W)`** button (shows progress label while generating).
  - **`Excel (CSV)`** export button.
  - **`बॅकअप घ्या` (.json)** and **`रिस्टोअर करा` (.json)** buttons.
- **Day Cards List (Mobile-Optimized Android Cards; Responsive Table on Tablet):**
  - **If `viewIsHoliday == true` (Red-tinted card):**
    - Shows `<dateLabel> (<dayName>)` + badge (`रविवार सुट्टी` or `सुट्टी`)
    - **"सुट्टी रद्द करा"** button + (in Actual tab when `actualOverridden`) **"नियोजितप्रमाणे करा"** button
    - Editable text field: `सुट्टीचे कारण:`
  - **If Working Day:**
    - Header row: `<dateLabel> (<dayName>)` + segmented toggle **`पूर्ण`** vs **`सकाळ/दुपार`** + **`सुट्टी घोषित`** button + (in Actual tab when `actualOverridden`) **`स्वतंत्र बदललेले`** badge & **`नियोजितप्रमाणे करा`** button.
    - **School Selector (`सकाळ सत्र` or single full-day + `दुपार सत्र` when split):**
      - Dropdown (`dropdownSchools` + `"इतर (मॅन्युअल टाइप करा)"`) -> selecting an item sets both `school` and `text` to that school name (NEVER UDISE). Selecting `"__manual__"` keeps `text` editable.
      - Editable multi-line text field below dropdown (`"भेट दिलेली शाळा / टिप्पणी..."`) for notes or manual school names.
    - **Work Type Selector (Morning + Afternoon when split):**
      - Dropdown (`WORK_TYPE_OPTIONS` + `"इतर (मॅन्युअल टाइप करा)"`) -> selecting copies option into `workText`.
      - Editable multi-line text field (`"कामाचा सविस्तर तपशील..."`).

---

## 6. Exact 4-Page Black & White A4 PDF Specification (Native Android)

Implement using **`android.graphics.pdf.PdfDocument`** combined with **`android.text.StaticLayout` / `TextPaint`** (with Devanagari-capable font such as bundled `NotoSansDevanagari-Regular.ttf` / `Bold.ttf` so Marathi matras and conjuncts render sharply without clipping).

- **Colors:** STRICTLY Black & White / Neutral Grayscale (`#FFFFFF` page background, `#000000` text & borders, `#F8F8F8` metadata fill, `#E5E7EB` table header fill, `#EDEDED` holiday row fill). Zero colored pixels.
- **Page Dimensions:** A4 Portrait (`595 x 842` PostScript points or high-DPI `2480 x 3508` canvas scaled into PDF page) with binding margin (`~14mm` left, `~7mm` right, `~6mm` top/bottom).
- **Exact 4 Pages:**
  - **Page 1:** `विभाग 1: नियोजित शाळा भेटी` — rows `records.subList(0, min(16, size))` (Days `1..16`), `showSignature = false`
  - **Page 2:** `विभाग 1: नियोजित शाळा भेटी` — rows `records.subList(16, size)` (Days `17..end`), `showSignature = true`
  - **Page 3:** `विभाग 2: प्रत्यक्ष शाळा भेटी` — `resolveEffectiveActualForDay(rec)` for Days `1..16`, `showSignature = false`
  - **Page 4:** `विभाग 2: प्रत्यक्ष शाळा भेटी` — `resolveEffectiveActualForDay(rec)` for Days `17..end`, `showSignature = true`
- **Page Layout Top-to-Bottom:**
  1. **Title:** `समूह साधन केंद्र समन्वयक मासिक दैनंदिनी — <sectionLabel>`
  2. **Double Horizontal Black Rule** (thick + thin lines)
  3. **2-Column Bordered Metadata Box:**
     - Left: `माहे: <Month> <Year>  |  केंद्र: <kendraName>` and below it `पंचायत समिती: <formatted>`
     - Right: `केंद्रप्रमुख: <name> (<mobile>)` and below it `जिल्हा परिषद: <formatted>`
     - Vertical divider line between left and right columns.
  4. **3-Column Table (16% / 33% / 51% width):**
     - Headers: `दिनांक व वार` | `नियोजित शाळा भेट` (or `प्रत्यक्ष शाळा भेट`) | `नियोजित कामाचे स्वरूप` (or `प्रत्यक्ष कामाचे स्वरूप`)
     - Row heights dynamically measured via `StaticLayout` so long Marathi text wraps cleanly and never clips, and rows expand evenly to fill the page cleanly without awkward whitespace.
     - **Holiday Row:** `#EDEDED` fill; Col 2+3 merged showing `सुट्टी: <reason>`.
     - **Split Row:** Bold `"सकाळ: "` prefix + morning text, crisp dashed horizontal divider inside Col 2 & Col 3, bold `"दुपार: "` prefix + afternoon text.
  5. **Signature Footer (ONLY on Page 2 and Page 4):**
     - Left signature line: **`केंद्रप्रमुख`** + `<kendraName>` below
     - Right signature line: **`शिक्षण विस्तार अधिकारी`** + `<panchayatSamiti or taluka>` below
- **Android Output UX:** Save as `Kendra_Dainandini_<SafeCenter>_<Month>_<Year>.pdf`, provide instant options to **Open/Preview PDF** or **Share** (WhatsApp/Print) via `FileProvider`.

---

## 7. CSV (Excel) Export & JSON Backup / Restore Specification

1. **CSV Export (`buildDiaryCsvExport`):**
   - Prepend UTF-8 BOM `\uFEFF` so Excel/WPS/Sheets displays Marathi Devanagari cleanly.
   - Row 1: Title `"समूह साधन केंद्र समन्वयक मासिक दैनंदिनी — <kendraName>"`
   - Row 2: Officer summary line (NO UDISE codes)
   - Row 3: Blank
   - Row 4 Header: `दिनांक व वार,सत्र,नियोजित भेट,नियोजित कामाचे स्वरूप,प्रत्यक्ष भेट,प्रत्यक्ष कामाचे स्वरूप`
   - Emit 1 row per full-day/holiday, or 2 rows (`सकाळ सत्र` & `दुपार सत्र`) whenever `rec.isSplit || effActual.isSplit`.
2. **JSON Backup & Restore:**
   - Export structure:
     ```json
     {
       "app": "MahasanghKendraDainandiniBackup",
       "version": 1,
       "exportedAt": "<ISO>",
       "userKey": "<mobile/userKey>",
       "setup": { ... },
       "months": { "<storageKey>": { "year": 2026, "monthIndex": 11, "monthName": "...", "updatedAt": "...", "records": [...] } }
     }
     ```
   - On Restore: validate header (`app == "MahasanghKendraDainandiniBackup"`), sanitize `schools` list (ensure no UDISE codes), write setup & months to local cache and push updated rows to SQL cleanly.

---

## 8. Final Verification Checklist for Target AI Studio Agent

Before completing implementation in the target Android project, verify every item:
- [ ] **No Suvidha Kendra / Website Links:** Zero extraneous hub cards, green website links, or membership modules added.
- [ ] **Zero UDISE Display/Storage:** Search the codebase and generated PDF/CSV/JSON outputs to confirm UDISE codes never appear anywhere in Diary UI, dropdowns, exports, or SQL diary JSON. Only school names are imported.
- [ ] **Pre-fill + Missing Field Fallback:** Existing mobile, email, officer/center info, and school names pre-populate automatically; if any field is empty/missing, user can fill and save it in Setup/Edit screen.
- [ ] **Minimal SQL Read/Write & Zero Background Sync:** Verify there are no `Timer`, `LaunchedEffect` polling loops, or keystroke DB writes; remote SQL is hit **only** on explicit **Save**, **Refresh**, or first-time cache miss, using 1 row per `(user_key, year, month)`.
- [ ] **Planned ↔ Actual Sync:** Edits in Planned automatically reflect in Actual until the user edits that specific day in Actual (`actualOverridden = true`); `"नियोजितप्रमाणे करा"` restores the link; `"शाळा क्रम पुन्हा भरा"` preserves existing holidays and overridden Actual days.
- [ ] **Exact 4-Page B&W A4 PDF:** Pages 1–2 show Planned (1–16, 17–end + signatures); Pages 3–4 show Actual (1–16, 17–end + signatures); Marathi ligatures (`StaticLayout`) render cleanly without overlapping or clipping.
