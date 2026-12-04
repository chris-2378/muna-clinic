Muna
Clinic patient management system
MVP Software Requirements Specification (SRS)
Version 1.0  ·  4 December 2026
Client	Santé Plus Polyclinic, Bamenda
Team	Team Agility
Course	Software Processes & Agile Practice, Module 1
Scrum Master / Product Owner	Engr Eugene
Developers (full stack)	Nemia, Chris
Analysts / Testers	Hansen, Kate
Stack	Next.js · TypeScript · Tailwind CSS · Supabase · Vercel
Repository	github.com/…/muna-clinic
 
Contents
1. Introduction
2. Overall description
3. MVP scope
4. System architecture and stack
5. User workflows
6. Functional requirements
7. Non-functional requirements
8. Data flow
9. Data model
10. Screens
11. What-if analysis: starter list for the testers
12. Testing approach
13. Definition of Done
14. Sprint plan and task split
15. Risks
16. Change log
Appendix A. Starter drug library (seed data for testing)
Appendix B. Starter lab test catalogue
Appendix C. Starter ICD-10 list
 
1. Introduction
1.1 Purpose
This document specifies what the Muna MVP must do, for whom, and how we will know it works. It is the single source of truth for the developers (Nemia, Chris), the analysts and testers (Hansen, Kate) and the Scrum Master (Engr Eugene). If something is not in this document, it is not in the MVP. Changes go through the Scrum Master and are recorded in the change log (section 16).
1.2 Product in one sentence
Muna is a bilingual patient management system for Santé Plus Polyclinic, Bamenda, that registers patients, runs the queue, records consultations, never loses a lab result, dispenses drugs by the unit with automatic restock alerts, and keeps working through power cuts by capturing paper records afterwards.
1.3 Background: why the previous system (ClinicCare) failed
Problem in the brief	Root cause	How Muna answers it
Requirements came as WhatsApp voice notes	No written specification	This SRS, with user stories and acceptance criteria
Pharmacy module counted boxes; pharmacy dispenses tablets	Users never consulted	Drug library stores pack size and dispenses in base units
Two weeks of lab work lost when a developer left	No version control	GitHub repo muna-clinic, pull requests, reviews
Lab results get lost	Results not linked to the patient record	Lab requests and results stored against the visit and shown on the patient timeline
Billing broke three times; fees doubled	No testing	Testers own "what-if" analysis; billing rules covered by automated tests
Paper used during power cuts is never entered	System ignored the environment	Paper catch-up screen with original timestamps and a backlog counter
Pharmacy stock-outs	No stock visibility	Low-stock, expiry and out-of-stock alerts, in-app and by daily email

1.4 Definitions
Term	Meaning
MVP	Minimum Viable Product: the smallest version that delivers real value and can be tested
SRS	Software Requirements Specification (this document)
Visit	One attendance of one patient on one day. Everything clinical hangs off a visit
Base unit	The smallest unit a drug is dispensed in (tablet, capsule, ml, vial, sachet)
Pack size	How many base units are in one box (e.g. 1 box = 100 tablets)
Batch	One delivery lot of a drug with its own batch number and expiry date
FEFO	First-Expiry-First-Out: dispense the batch that expires soonest first
RLS	Row Level Security: database rules in Supabase that decide which rows each role can see or change
ICD-10	International Classification of Diseases, 10th revision; standard diagnosis codes
Downtime	A period when power or internet is down and staff work on paper
Must / Should / Could	Priority words: Must = required for MVP; Should = important, built if time allows; Could = nice to have

1.5 References
•	ClinicCare scenario brief, Module 1 Task (Engr. Kah Kissinger)
•	Team pre-sprint research documents (5 members), 4 December 2026
•	Team role meeting decisions, 4 December 2026, 3:00am
2. Overall description
2.1 Users and roles
Role	Who	What they do in Muna	Cannot do
Admin	IT/administrator	Create and deactivate staff accounts, assign roles, view the access log, manage drug and lab catalogues, set tariffs	Write clinical notes
Receptionist	Records clerk	Search and register patients, print the QR card, add patients to the queue, enter paper records after downtime	See consultation notes or lab results
Nurse	Nursing staff	See the queue, record vital signs, mark priority	Write diagnoses, prescribe, dispense
Doctor	Medical staff	Call next patient, view full patient history, record consultation and diagnosis, request lab tests, prescribe	Change stock, change lab results
Lab Technician	Laboratory	See the lab worklist, record sample collection, enter results, attach files	Prescribe, see billing
Pharmacist	Pharmacy	Manage the drug library and batches, receive stock, dispense prescriptions, see and resolve alerts	Write diagnoses
Cashier (stretch)	Finance desk	Create invoices, record payments, see the daily total	See clinical notes

2.2 Operating environment
•	Low-cost Android tablets (Chrome) and two desktop PCs, screen widths from 768px (tablet portrait) to 1920px.
•	Installed as a Progressive Web App (add to home screen) or used in the browser.
•	Hosted on Vercel and Supabase for the MVP (cloud). The architecture must allow a later move to a server inside the clinic.
2.3 Constraints
•	Medical data is confidential: every access to a patient record is logged (brief requirement).
•	Interface in English and French (brief requirement).
•	Build time: one sprint, ending with the in-person session at 12pm on 4 December 2026.
•	Only fake (seed) patient data is ever used in development, testing and the demo.
2.4 Assumptions
•	Staff have basic smartphone literacy.
•	Internet is available during the demo. Full offline sync is out of scope; the paper catch-up feature covers downtime.
•	Drug, lab test and ICD-10 starter lists in the appendices are seed data for testing and must be reviewed by the pharmacist and head of lab before real use.
3. MVP scope
3.1 In scope (this sprint)
ID	Feature	Priority	Value to the clinic
F9	Login, roles and access log	Must	Protects confidential records and proves who saw what
F1	Patient registration, search and QR card	Must	Ends the two-hour folder hunt
F2	Queue with priority	Must	Order and fairness in the waiting hall
F3	Consultation record (light)	Must	Doctor sees and records history in one place
F4	Lab requests and results	Must	Lab results can no longer be lost
F5	Pharmacy: drug library, dispensing by unit, restock alerts	Must	Fewer stock-outs, no expired drugs dispensed
PB	Paper catch-up (downtime records)	Must	No record lost to a power cut
L10N	English / French switch	Must	Brief requirement; usable by all staff
F6	Basic billing	Stretch	Accurate invoices and a daily cash total

3.2 Out of scope (roadmap after the MVP)
Feature	Value	Why it waits
Full billing: MoMo/Orange Money APIs, insurance	Correct revenue, fewer cashier errors	Payment API setup and careful testing
Maternity / antenatal care (F7)	Fewer missed visits, high-risk mothers flagged	Needs the nursing supervisor and an SMS service
SMS / WhatsApp alerts to patients	Patients wait outside instead of in the hall	Paid SMS gateway
District reports and dashboard (F8)	Monthly report built automatically	Needs weeks of real data
Full offline mode with sync (F10)	Work continues with no network at all	Sync is complex; designed for now, built later
QR-coded downtime forms	Faster paper catch-up	Builds on the MVP paper screen
Patient visit timeline across all modules	Full story at a glance	MVP shows a simpler timeline first

4. System architecture and stack
 
Figure 1. Muna MVP architecture
Layer	Technology	Use in Muna
Framework	Next.js (App Router)	Pages, layouts, Server Actions for all writes
Language	TypeScript (strict mode)	Types generated from the Supabase schema so screens and database never disagree
Styling	Tailwind CSS	Design tokens from the design card (palette, fonts)
Database	Supabase Postgres	All tables in section 9; RLS on every table
Auth	Supabase Auth	Email + password; role stored in profiles.role
Files	Supabase Storage	Private bucket lab-results for photos/PDFs; signed URLs only
Scheduled jobs	pg_cron + Supabase Edge Function	Daily alert check and email digest at 07:00
Email	Email provider (e.g. Resend)	Daily stock alert digest to pharmacist and admin
Translations	next-intl	messages/en.json and messages/fr.json
QR codes	qrcode npm package	QR containing the Muna ID
Hosting	Vercel	Preview deploy per pull request; production from main
Code	GitHub: muna-clinic	Branch per card, pull request, one reviewer

Engineering rules
•	No secrets in the repo: .env.local for keys; the Supabase service role key is used only on the server.
•	Every write goes through a Server Action that checks the user's role, writes the change, and writes an audit_logs row.
•	Branch names: feat/f1-registration, fix/queue-number-reset. Commit messages say what and why.
•	main is always deployable. Nobody pushes straight to main.
5. User workflows
5.1 Outpatient journey (end to end)
 
Figure 2. Outpatient journey across roles
5.2 Workflow by role
Receptionist
1.	Logs in, lands on the Reception page.
2.	Searches the patient by name, phone, Muna ID or by scanning the QR card.
3.	If not found: registers the patient; the system creates the Muna ID and shows the QR card to print.
4.	Adds the patient to today's queue and sets a priority flag if needed; the system gives a queue number (e.g. A-014).
5.	After a power cut: opens Paper catch-up, logs the downtime session and enters each paper form with its original time.
Nurse
1.	Sees the queue (Waiting patients first, priority on top).
2.	Opens a patient, records vital signs (temperature, BP, pulse, respiratory rate, weight, SpO2).
3.	Status changes to Ready for doctor.
Doctor
1.	Sees the queue of Ready patients and presses Call next; status becomes In consultation.
2.	Sees the patient summary: previous visits, diagnoses, lab results, prescriptions, today's vitals.
3.	Records symptoms, diagnosis (ICD-10 search or free text) and notes.
4.	Requests lab tests and/or writes a prescription from the drug library.
5.	Ends the consultation, or puts the visit on hold while waiting for lab results.
Lab Technician
1.	Sees the lab worklist (Requested, Sample taken), urgent first.
2.	Marks sample taken, then enters the result value and attaches a photo/PDF if needed.
3.	Abnormal results are flagged; the requesting doctor is notified in-app.
Pharmacist
1.	Sees pending prescriptions and the alerts panel.
2.	Dispenses each prescription item in base units; the system picks the batch (FEFO) and deducts stock.
3.	Receives deliveries: drug, batch number, expiry, quantity in boxes (converted to units).
4.	Reviews alerts: low stock, expiring, expired, out of stock; acknowledges or resolves them.
Admin
1.	Creates staff accounts and assigns roles; deactivates leavers (never deletes).
2.	Views and filters the access log.
3.	Maintains drug, lab test and ICD-10 lists and (stretch) tariffs.
5.3 Lab result flow
 
Figure 3. Lab request to reviewed result
5.4 Pharmacy dispensing and restock alerts
 
Figure 4. Stock in, dispensing and the alert engine
6. Functional requirements
Each requirement has an ID for traceability. User stories follow "As a ..., I want ..., so that ...". Acceptance criteria use Given / When / Then and are what the testers check.
6.1 F9: Login, roles and access log (Must)
ID	Requirement
FR-9.1	Staff log in with email and password. There is no public sign-up; only the Admin creates accounts.
FR-9.2	Each user has exactly one role from section 2.1. Menus and pages show only what the role allows.
FR-9.3	Permissions are enforced in the database (RLS) and in Server Actions, not only by hiding buttons.
FR-9.4	Every view, create, update and print of patient data writes an audit_logs row: who, what, which patient, when.
FR-9.5	Only the Admin can view the access log, filtered by user, patient and date.
FR-9.6	Sessions expire after 30 minutes of inactivity on shared tablets.
FR-9.7	Deactivated users cannot log in; their past records remain.

•	Story: As an Admin, I want to see who opened a patient's record, so that I can prove confidentiality is respected.
◦	Given a doctor opened patient SP-2026-00007, when the Admin filters the log by that patient, then the entry shows the doctor's name, the action "view" and the time.
•	Story: As a Receptionist, I must not see consultation notes, so that clinical data stays private.
◦	Given I am logged in as Receptionist, when I open a patient, then I see demographics and visits only, and a direct request for consultation data returns nothing.
6.2 F1: Patient registration, search and QR card (Must)
ID	Requirement
FR-1.1	Required fields: full name, sex, date of birth (or estimated age), phone, address/quarter. Optional: next of kin name and phone.
FR-1.2	The system generates a unique Muna ID: SP-YYYY-NNNNN (e.g. SP-2026-00001), sequential per year, never reused.
FR-1.3	The system shows the Muna ID as a QR code with a Print card button (card: clinic name, patient name, ID, QR).
FR-1.4	Search by name (partial, accent-insensitive: "Ngwa" finds "Ngwà"), phone, Muna ID, or by scanning the QR with the tablet camera.
FR-1.5	Duplicate check before saving: same name and date of birth, or same phone, shows possible matches. The receptionist must confirm "new patient" to continue.
FR-1.6	Patient details can be edited by Receptionist and Admin; every change is logged.

•	Story: As a Receptionist, I want to find a returning patient in seconds, so that they do not wait while I search for a folder.
◦	Given patient "Ngwa Mirabel" exists, when I type "ngwa", then she appears in the results in under 2 seconds.
•	Story: As a Receptionist, I want a warning about possible duplicates, so that one patient does not get two records.
◦	Given a patient with phone 677 000 111 exists, when I register a new patient with the same phone, then the system shows the existing record and asks me to confirm.
6.3 F2: Queue with priority (Must)
ID	Requirement
FR-2.1	Adding a patient to the queue creates a visit for today and a queue number A-NNN, starting at A-001 each day.
FR-2.2	Priority flags: Emergency, Pregnant, Elderly (65+), Child under 5. Priority patients appear at the top, Emergency first.
FR-2.3	Statuses: Waiting → Vitals done → In consultation → Waiting for lab → Done. Also No-show (left) and Cancelled.
FR-2.4	The doctor's Call next button takes the highest-priority, longest-waiting patient whose vitals are done.
FR-2.5	A patient can only be in today's queue once at a time.
FR-2.6	The queue screen updates live (Supabase Realtime) without refreshing.
FR-2.7	The queue shows how long each patient has waited.

•	Story: As a Doctor, I want to press Call next, so that I always see the right patient without arguing about order.
◦	Given patients A-003 (normal, waiting 40 min) and A-007 (Pregnant, waiting 10 min) have vitals done, when I press Call next, then A-007 is called.
•	Story: As a Receptionist, I want the system to refuse a second queue entry, so that the same patient is not seen twice.
◦	Given A-004 is already Waiting, when I try to add the same patient again, then I see "Already in today's queue as A-004".
6.4 F3: Consultation record (Must)
ID	Requirement
FR-3.1	Nurse records vitals: temperature (°C), blood pressure (mmHg), pulse (bpm), respiratory rate, weight (kg), SpO2 (%). Values outside safe ranges are highlighted.
FR-3.2	Doctor records symptoms, one or more diagnoses (ICD-10 search from the starter list, or free text) and notes.
FR-3.3	Doctor sees a patient summary: last visits, diagnoses, lab results and prescriptions, newest first.
FR-3.4	Doctor can request lab tests (F4) and write a prescription (F5) from the consultation screen.
FR-3.5	A saved consultation can be amended only by its author, and the original version is kept in the log.
FR-3.6	Autosave every 30 seconds so a dropped connection does not lose the doctor's typing.

•	Story: As a Doctor, I want to see the patient's previous lab results, so that I do not repeat tests or miss history.
◦	Given the patient had a malaria RDT last week, when I open today's consultation, then the result and date appear in the summary.
6.5 F4: Lab requests and results (Must)
ID	Requirement
FR-4.1	Doctor requests one or more tests from the lab catalogue (Appendix B), with normal or urgent priority.
FR-4.2	The request appears instantly in the lab worklist, urgent first, showing patient, test and waiting time.
FR-4.3	Statuses: Requested → Sample taken → Result ready → Reviewed by doctor. Also Cancelled (with reason).
FR-4.4	Lab Technician enters the result as a value (number, positive/negative, or text depending on test) and can attach a photo or PDF (max 5 MB, JPG/PNG/PDF).
FR-4.5	Results outside the normal range are flagged abnormal (red) and the requesting doctor gets an in-app notification.
FR-4.6	Every result is permanently linked to the visit and patient. Results cannot be deleted, only corrected, with the old value kept in the log.
FR-4.7	Files are stored in a private bucket and opened only through short-lived signed links by authorised roles.

•	Story: As a Doctor, I want lab results to appear on the patient record automatically, so that no result is ever lost.
◦	Given I requested an FBC, when the lab enters the result, then it appears on the patient's record and I get a notification.
•	Story: As a Lab Technician, I want to attach a photo of the analyser printout, so that the original is kept with the record.
◦	Given I have a 2 MB photo, when I attach it to the result, then it is saved and only lab and doctor roles can open it.
6.6 F5: Pharmacy: drug library, dispensing and restock alerts (Must)
Drug library. The pharmacy works like a library catalogue: every drug the clinic stocks is one record, and its stock lives in batches.
ID	Requirement
FR-5.1	Drug record: name, generic name, form (tablet, capsule, syrup, injection, infusion, sachet, inhaler, cream), strength, base unit, pack size (units per box), reorder level (in base units), active/inactive.
FR-5.2	Batch record: drug, batch number, expiry date, quantity in base units. A drug's stock = sum of its non-expired batches.
FR-5.3	Receive stock: the pharmacist enters boxes; the system converts to base units (e.g. 3 boxes × 100 = 300 tablets) and records a stock movement.
FR-5.4	Every change in stock (receive, dispense, adjust, expire, return) is a stock_movements row with a reason and user. Stock is never edited directly.
FR-5.5	Search drugs by name or generic name; see stock, batches and expiry dates at a glance.

Dispensing.
ID	Requirement
FR-5.6	Doctor prescribes from the drug library: drug, dose, frequency, duration, and total quantity in base units (calculated, editable).
FR-5.7	Prescriptions appear in the pharmacy queue as Pending.
FR-5.8	When dispensing, the system picks batches by FEFO and never from an expired batch.
FR-5.9	If stock is insufficient, the pharmacist can dispense partially; the remainder stays Pending and an Out-of-stock alert is raised.
FR-5.10	Dispensing and stock deduction happen in one database transaction, so stock can never go negative.
FR-5.11	Prescription statuses: Pending → Partly dispensed → Dispensed. Also Cancelled.

Restock alerts.
ID	Alert	Rule	Severity
FR-5.12	Low stock	Total non-expired units ≤ reorder level	Warning (amber)
FR-5.13	Expiring soon	A batch expires within 90, 60 or 30 days	Info at 90, warning at 60, high at 30
FR-5.14	Expired	A batch is past its expiry date; it is blocked from dispensing	Critical (red)
FR-5.15	Out of stock	Total non-expired units = 0, or a prescription could not be filled	Critical (red)

ID	Requirement
FR-5.16	Alerts are checked after every stock change and once daily at 07:00 (for expiry dates).
FR-5.17	Alerts show on the dashboard panel and as a badge on the Pharmacy menu for Pharmacist and Admin.
FR-5.18	A daily email digest at 07:00 lists all open alerts to the pharmacist and admin. No email is sent when there are no alerts.
FR-5.19	The same alert is not created twice while open; it closes automatically when the condition clears (e.g. stock received).
FR-5.20	Pharmacist can acknowledge an alert with a note (e.g. "order placed with supplier").

•	Story: As a Pharmacist, I want to dispense by the tablet while receiving by the box, so that stock matches what I actually hand out.
◦	Given Amoxicillin 500 mg has pack size 100 and 300 units in stock, when I dispense 21 capsules, then stock shows 279 and a stock movement records the dispense.
•	Story: As a Pharmacist, I want to be warned before a drug runs out, so that I can reorder in time.
◦	Given Paracetamol has reorder level 200 and 210 units, when I dispense 20, then a Low stock alert appears and is in tomorrow's email.
•	Story: As a Pharmacist, I want expired stock blocked, so that no patient receives an expired drug.
◦	Given batch B-01 expired yesterday, when I dispense that drug, then the system skips B-01 and uses the next valid batch, or shows Out of stock.
6.7 PB: Paper catch-up (Must)
ID	Requirement
PB-1	A printable blank Downtime form (A5) with fields matching registration, vitals, diagnosis and prescription, plus a box for the original time.
PB-2	Receptionist or Admin logs a downtime session: start time, end time, number of paper forms used.
PB-3	Each paper form is entered through the Paper catch-up screen: find or register the patient, enter the original date and time, then the clinical details.
PB-4	Records entered this way are marked source = paper and keep both times: when it happened (occurred_at) and when it was typed (entered_at).
PB-5	A backlog counter shows forms used minus forms entered for each open downtime session. A session cannot be closed while its counter is above zero.
PB-6	Clinical sections (diagnosis, prescription) can only be entered by a Doctor, even from paper.

•	Story: As a Receptionist, I want to enter paper records after a power cut with their real time, so that the patient history is complete and accurate.
◦	Given a downtime session with 12 forms, when I have entered 9, then the counter shows "3 paper records not yet entered".
6.8 L10N: English / French (Must)
ID	Requirement
L-1	Language switch (EN / FR) in the header; choice saved on the user's profile.
L-2	All labels, buttons, messages and emails come from translation files; no hard-coded text.
L-3	Drug, lab test and diagnosis names show in the selected language where a translation exists.
L-4	Dates as DD/MM/YYYY and 24-hour time; amounts in XAF without decimals (e.g. 5 000 XAF).

6.9 F6: Basic billing (Stretch)
ID	Requirement
FR-6.1	One invoice per visit, built from tariffs: consultation fee, lab tests, dispensed drugs.
FR-6.2	Prices come only from the tariff table set by Admin; cashiers cannot type prices.
FR-6.3	Payment methods: Cash, MTN MoMo, Orange Money (transaction reference recorded manually).
FR-6.4	An invoice item can never be added twice for the same service on the same visit.
FR-6.5	Daily total by payment method for the cashier and admin.
FR-6.6	Automated tests cover every price calculation before the feature can merge.

7. Non-functional requirements
ID	Category	Requirement
NFR-1	Performance	Pages load in under 3 seconds on a mid-range Android tablet on 3G; search results in under 2 seconds
NFR-2	Security	HTTPS only; RLS on every table; passwords handled by Supabase Auth; service key never in the browser
NFR-3	Privacy	Access log on every patient record access; only fake data outside production
NFR-4	Integrity	Stock and dispensing in transactions; no deletes of clinical records (soft-delete or correction only)
NFR-5	Usability	Touch targets at least 44px; body text at least 16px; works in portrait and landscape tablets
NFR-6	Accessibility	Colour contrast at least 4.5:1; red never the only signal (icon + text too)
NFR-7	Reliability	Autosave on long forms; clear error and retry messages when the network drops
NFR-8	Maintainability	TypeScript strict; generated Supabase types; folder per feature; README with setup steps
NFR-9	Portability	No vendor lock-in in business logic, so the system can move to a clinic server later
NFR-10	Backup	Supabase daily backups enabled; restore steps documented

8. Data flow
8.1 Level 0: context diagram
 
Figure 5. Data flow diagram, level 0
8.2 Level 1: main processes and data stores
 
Figure 6. Data flow diagram, level 1
Process	Inputs	Outputs	Data stores
1.0 Authenticate & authorise	Login details	Session, role	D1 Users, D8 Access log
2.0 Register & find patient	Patient details, search terms	Muna ID, QR card, patient record	D2 Patients
3.0 Manage queue	Add-to-queue requests, priority	Queue number, live queue	D3 Visits & queue
4.0 Record consultation	Vitals, symptoms, diagnosis, notes	Consultation, lab requests, prescriptions	D2, D3, D4
5.0 Process lab requests	Requests, results, files	Worklist, results on record, notifications	D5
6.0 Manage stock & dispense	Deliveries, prescriptions	Dispensations, stock levels	D6
7.0 Generate alerts	Stock levels, expiry dates	Alerts, daily email	D6, D7
8.0 Capture paper records	Paper forms, downtime sessions	Visits and consultations marked paper	D3, D4

9. Data model
9.1 Entity relationship diagram
 
Figure 7. Entity relationship diagram
9.2 Table specifications
All tables have id uuid primary key default gen_random_uuid(), created_at timestamptz default now() and RLS enabled.
Table	Key columns	Notes
profiles	id (= auth.users.id), full_name, role, language, is_active	role is an enum: admin, receptionist, nurse, doctor, lab_tech, pharmacist, cashier
patients	muna_id (unique), full_name, sex, date_of_birth, phone, address, next_of_kin_name, next_of_kin_phone, created_by	muna_id generated by a database function; index on name and phone for search
visits	patient_id, visit_date, status, source (live, paper), occurred_at, entered_at, downtime_session_id, created_by	one row per attendance
queue_entries	visit_id, queue_date, number, priority, status, called_by, called_at	unique (queue_date, number); unique active entry per patient per day
consultations	visit_id, doctor_id, vitals (jsonb), symptoms, notes, status	vitals: temp_c, bp_sys, bp_dia, pulse, resp_rate, weight_kg, spo2
consultation_diagnoses	consultation_id, icd10_code, free_text	either code or free text required
icd10_codes	code, label_en, label_fr	seeded from Appendix C
prescriptions	consultation_id, status	
prescription_items	prescription_id, drug_id, dose, frequency, duration_days, quantity_units, dispensed_units	
lab_tests	name_en, name_fr, result_type (numeric, pos_neg, text), unit, normal_min, normal_max	seeded from Appendix B
lab_requests	visit_id, test_id, requested_by, priority, status, sample_taken_at	
lab_results	lab_request_id, value, is_abnormal, file_path, entered_by, reviewed_by, reviewed_at	corrections create a new row; old row kept
drugs	name, generic_name, form, strength, base_unit, pack_size, reorder_level, is_active	seeded from Appendix A
drug_batches	drug_id, batch_no, expiry_date, qty_units	check qty_units >= 0
stock_movements	batch_id, type (receive, dispense, adjust, expire, return), qty_units (+/-), reason, user_id	the only way stock changes
dispensations	prescription_item_id, batch_id, qty_units, pharmacist_id	
alerts	drug_id, batch_id, type (low_stock, expiring, expired, out_of_stock), severity, status (open, acknowledged, resolved), note	unique open alert per type and drug/batch
audit_logs	user_id, action, entity, entity_id, patient_id, details (jsonb), at	insert-only; no update or delete for anyone
downtime_sessions	started_at, ended_at, forms_used, logged_by, status	
tariffs, invoices, invoice_items, payments	(stretch)	see FR-6

9.3 Access rules (RLS summary)
Data	Admin	Reception	Nurse	Doctor	Lab	Pharmacy	Cashier
Patients (demographics)	Read/Write	Read/Write	Read	Read	Read	Read	Read
Queue and visits	Read/Write	Read/Write	Read/Write	Read/Write	Read	Read	Read
Vitals	Read	None	Read/Write	Read	None	None	None
Consultations, diagnoses	None	None	None	Read/Write	None	None	None
Lab requests and results	None	None	None	Read/Write requests, read results	Read/Write results	None	None
Prescriptions	None	None	None	Read/Write	None	Read, dispense	None
Drugs, batches, alerts	Read/Write	None	None	Read drugs	None	Read/Write	None
Audit log	Read	None	None	None	None	None	None
Invoices (stretch)	Read	None	None	None	None	None	Read/Write

10. Screens
Route	Screen	Roles	Purpose
/login	Login	All	Email + password, language switch
/dashboard	Dashboard	All	Role-specific home: today's queue count, alerts, shortcuts
/patients	Patient search	Reception, Nurse, Doctor, Admin	Search by name/phone/ID, scan QR
/patients/new	Register patient	Reception, Admin	Form with duplicate check, QR card
/patients/[id]	Patient record	By role	Demographics, visit history, timeline
/queue	Queue board	Reception, Nurse, Doctor	Live queue with priority and waiting times
/visits/[id]/vitals	Vitals	Nurse	Record vital signs
/visits/[id]/consultation	Consultation	Doctor	Diagnosis, notes, lab requests, prescription
/lab	Lab worklist	Lab	Pending requests, enter results, attach files
/pharmacy	Pharmacy queue	Pharmacist	Pending prescriptions, dispense
/pharmacy/drugs	Drug library	Pharmacist, Admin	Drugs, batches, stock, receive stock
/pharmacy/alerts	Alerts	Pharmacist, Admin	Open alerts, acknowledge
/downtime	Paper catch-up	Reception, Doctor, Admin	Downtime sessions, enter paper forms, print blank form
/admin/users	Staff accounts	Admin	Create, assign role, deactivate
/admin/audit	Access log	Admin	Filter by user, patient, date
/billing	Billing (stretch)	Cashier, Admin	Invoices, payments, daily total

11. What-if analysis: starter list for the testers
Hansen and Kate own this section. For each feature they ask "what if...?", decide the expected behaviour, and give it to the developers before or while they build. Every confirmed what-if becomes a test case. The list below is a starting point, not the finished analysis.
#	Feature	What if...	Expected behaviour
W1	F9	A nurse leaves a tablet logged in and walks away?	Auto logout after 30 minutes of inactivity; 5-minute warning
W2	F9	A receptionist types a consultation URL directly?	Access denied page; RLS returns no data; attempt logged
W3	F9	A staff member resigns?	Admin deactivates the account; login fails; history stays
W4	F1	Two patients have the same name?	Both allowed; search shows date of birth and phone to tell them apart
W5	F1	The patient does not know their date of birth?	Estimated age field; system stores an approximate year, flagged as estimated
W6	F1	Mother and baby share the mother's phone?	Duplicate warning can be dismissed; both records saved
W7	F1	The patient lost their QR card?	Search by name or phone; reprint the card
W8	F2	A patient leaves before being called?	Receptionist or nurse marks No-show; it does not block the queue
W9	F2	An emergency arrives when the doctor is busy?	Emergency goes to the top; banner on the doctor's screen
W10	F2	Two doctors press Call next at the same moment?	Database lock gives the patient to one doctor only; the other gets the next patient
W11	F2	The queue passes midnight?	Numbering restarts at A-001 for the new date; open visits from yesterday stay visible until closed
W12	F3	The connection drops while the doctor is typing?	Autosave keeps the draft; a "not saved" banner shows until the connection returns
W13	F3	A vital sign is typed wrong (temperature 375)?	Out-of-range warning; value must be confirmed or corrected
W14	F3	The diagnosis is not in the ICD-10 list?	Free-text diagnosis allowed
W15	F4	The lab enters a result for the wrong patient?	Result cannot be deleted; lab corrects it with a reason; old value kept in the log; doctor notified
W16	F4	The uploaded file is too big or the wrong type?	Clear error: JPG, PNG or PDF up to 5 MB
W17	F4	A critical result comes in while the doctor has gone home?	Result flagged on the patient record and in the doctor's notifications; visible to any doctor next
W18	F4	A test is requested but the sample is never taken?	Request stays in worklist with waiting time; lab or doctor can cancel with a reason
W19	F5	A prescription asks for more tablets than are in stock?	Partial dispense; remainder pending; Out-of-stock alert
W20	F5	Two batches exist, one expiring next week?	FEFO: dispense from the batch expiring next week first
W21	F5	A batch expired yesterday but still has units?	Blocked from dispensing; Expired alert; pharmacist records disposal as a stock movement
W22	F5	The pharmacist enters a delivery of 0 or negative boxes?	Validation error; quantity must be at least 1
W23	F5	Stock is received for a drug with an open Low stock alert?	Alert resolves automatically if stock is now above the reorder level
W24	F5	Two pharmacists dispense the last units at the same moment?	Transaction ensures stock never goes below zero; the second sees "insufficient stock"
W25	F5	The email service is down at 07:00?	In-app alerts still show; email retried; failure logged
W26	PB	Power returns but someone enters the same paper form twice?	Duplicate check on patient + original time warns before saving
W27	PB	A paper record's original time is in the future?	Validation error: time must be within the downtime session
W28	L10N	A label is missing in French?	Falls back to English and is listed in a missing-translations check
W29	F6	A cashier tries to change a price?	Not possible; prices come only from tariffs
W30	F6	The same lab test is billed twice for one visit?	Blocked by the one-item-per-service rule

12. Testing approach
•	Who: Hansen and Kate test every card before it moves from Verify to Done. Developers never test their own card for sign-off.
•	What: each acceptance criterion in section 6, each confirmed what-if in section 11, and a smoke test of the full outpatient journey (Figure 2).
•	How: test on a real Android tablet and a PC, in English and French, with each role's test account.
•	Bugs: each bug becomes a Trello card in To Do with steps, expected vs actual, screenshot and severity: S1 (wrong data, wrong money, data leak, crash) is fixed before anything else; S2 (feature not usable) is fixed before the demo; S3 (cosmetic) goes to the backlog.
•	Automated tests: unit tests for unit conversion, FEFO batch selection, alert rules, queue ordering and (stretch) billing totals.
Test accounts (seed): admin@muna.test, reception@muna.test, nurse@muna.test, doctor@muna.test, lab@muna.test, pharmacy@muna.test, cashier@muna.test (passwords shared privately, never in the repo).
13. Definition of Done
A card is Done only when all of these are true:
1.	It meets every acceptance criterion in this SRS.
2.	Its what-if cases from section 11 are handled.
3.	Code is reviewed in a pull request by the other developer and merged to main.
4.	A tester who did not build it has tested it on the live Vercel link and signed off on the card.
5.	All labels exist in English and French.
6.	Every patient data access in it writes to the access log.
14. Sprint plan and task split
Time (4 Dec)	Activity
Now – 6:30am	Design card closes; repo, Supabase project and Vercel set up; schema and seed data
6:30 – 9:00am	Build F9, F1, F2 (Nemia: F1, F2 screens; Chris: auth, RLS, audit, schema)
9:00am	Scope check: anything not started moves to the roadmap
9:00 – 11:30am	Build F3, F4, F5, PB; testers test finished cards
12:00pm (in person)	Integrate, test the full journey, fix S1/S2 bugs, deploy, demo, retrospective

Person	Role	Cards
Engr Eugene	Scrum Master / Product Owner	Repo + Supabase + Vercel setup, seed data, Trello, scope decisions, final report and memo, billing (stretch) if time allows
Nemia	Developer (full stack)	App shell and navigation, language switch, F1 registration/search/QR, F2 queue, F3 consultation screens, PB paper catch-up
Chris	Developer (full stack)	Database schema, auth and roles, RLS, audit log, F4 lab, F5 drug library, dispensing and alert engine, daily email
Hansen	Analyst / Tester	What-ifs and testing for F9, F1, F2, F3, PB
Kate	Analyst / Tester	What-ifs and testing for F4, F5 (including alerts), L10N, F6

15. Risks
Risk	Likelihood	Impact	Mitigation
Scope too big for one sprint (7 features)	High	High	Priority order F9 → F1 → F2 → F3 → F4 → F5 → PB; 9am scope check
Pharmacy logic errors (units, FEFO)	Medium	High	Unit tests on conversion and FEFO; Kate's what-ifs before coding
RLS mistakes expose data	Medium	High	Test every role against every table (section 9.3)
Integration conflicts between two developers	Medium	Medium	Small pull requests; shared types from one schema; merge often
Email setup delays	Medium	Low	In-app alerts first; email last
Team fatigue (overnight sprint)	High	Medium	Clear cards, short stand-ups, breaks

16. Change log
Version	Date	Author	Change
1.0	4 Dec 2026	Engr Eugene	First release for the sprint

Appendix A. Starter drug library (seed data for testing)
Seed data only; the pharmacist must confirm forms, strengths and pack sizes before real use.
Drug	Form	Strength	Base unit	Pack size	Reorder level
Artemether/Lumefantrine	Tablet	20/120 mg	tablet	24	240
Artesunate	Injection	60 mg	vial	1	30
Quinine	Tablet	300 mg	tablet	100	200
Paracetamol	Tablet	500 mg	tablet	100	500
Paracetamol	Syrup	120 mg/5 ml	bottle	1	20
Ibuprofen	Tablet	400 mg	tablet	100	300
Diclofenac	Tablet	50 mg	tablet	100	200
Amoxicillin	Capsule	500 mg	capsule	100	300
Amoxicillin	Suspension	125 mg/5 ml	bottle	1	20
Amoxicillin/Clavulanate	Tablet	625 mg	tablet	14	140
Ciprofloxacin	Tablet	500 mg	tablet	100	200
Metronidazole	Tablet	250 mg	tablet	100	300
Cotrimoxazole	Tablet	480 mg	tablet	100	200
Doxycycline	Capsule	100 mg	capsule	100	200
Ceftriaxone	Injection	1 g	vial	1	30
Gentamicin	Injection	80 mg	ampoule	10	30
Oral rehydration salts	Sachet	20.5 g	sachet	50	100
Zinc	Tablet	20 mg	tablet	100	200
Ferrous sulfate + folic acid	Tablet	200 mg + 0.4 mg	tablet	100	300
Folic acid	Tablet	5 mg	tablet	100	200
Sulfadoxine/Pyrimethamine	Tablet	500/25 mg	tablet	3	60
Albendazole	Tablet	400 mg	tablet	1	50
Omeprazole	Capsule	20 mg	capsule	28	140
Metformin	Tablet	500 mg	tablet	100	300
Amlodipine	Tablet	5 mg	tablet	30	150
Hydrochlorothiazide	Tablet	25 mg	tablet	100	200
Salbutamol	Inhaler	100 mcg/dose	inhaler	1	10
Chlorphenamine	Tablet	4 mg	tablet	100	200
Oxytocin	Injection	10 IU	ampoule	10	30
Sodium chloride 0.9%	Infusion	500 ml	bag	1	40

Appendix B. Starter lab test catalogue
Test	Result type	Normal / expected
Malaria rapid diagnostic test	Positive / negative	Negative
Malaria thick film	Text (parasites/µl)	No parasites seen
Full blood count (FBC)	Text + file	Lab reference ranges
Haemoglobin	Number (g/dl)	Set by lab (by sex/age)
Blood glucose (random)	Number (mmol/l)	Set by lab
Blood glucose (fasting)	Number (mmol/l)	Set by lab
Urinalysis (dipstick)	Text	Negative for protein, glucose, nitrites
Urine pregnancy test (hCG)	Positive / negative	Context
HIV rapid test	Positive / negative	Negative
Hepatitis B (HBsAg)	Positive / negative	Negative
Syphilis (RPR/VDRL)	Positive / negative	Negative
Typhoid (Widal)	Text	Lab interpretation
Stool examination	Text	No ova or parasites
Blood group and Rhesus	Text	—
Serum creatinine	Number (µmol/l)	Set by lab

Normal ranges are configured by the head of lab; the system flags values outside them.
Appendix C. Starter ICD-10 list
Code	Diagnosis
B50.9	Plasmodium falciparum malaria, unspecified
B54	Unspecified malaria
A01.0	Typhoid fever
A09	Infectious gastroenteritis and colitis, unspecified
J06.9	Acute upper respiratory infection, unspecified
J18.9	Pneumonia, unspecified organism
J45.9	Asthma, unspecified
N39.0	Urinary tract infection, site not specified
I10	Essential (primary) hypertension
E11.9	Type 2 diabetes mellitus without complications
K29.7	Gastritis, unspecified
D64.9	Anaemia, unspecified
R50.9	Fever, unspecified
R51	Headache
M54.5	Low back pain
H10.9	Conjunctivitis, unspecified
L08.9	Local infection of skin and subcutaneous tissue, unspecified
B86	Scabies
B20	HIV disease
Z34.9	Supervision of normal pregnancy, unspecified

French labels are added to the icd10_codes table during seeding.
