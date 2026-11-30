# AcciVoice Kerala: 3-minute demo

A script for presenting (or recording) the whole system: a witness reports by voice, police and
the hospital respond by voice, and the incident is closed — with the witness informed throughout.

**Live demo:** [accivoice-kerala-mu.vercel.app](https://accivoice-kerala-mu.vercel.app/) — runs
in demo mode, no sign-up or keys. (Or locally: `docker compose up --build` → `http://localhost:3000`.)

## Before you start

- **Browser:** Chrome. On a laptop, zoom to 110–125% if you're recording.
- **Voice:** [Wispr Flow](https://wisprflow.ai) on Mac or Windows (hold **Fn** on Mac, **Ctrl + Win**
  or **Caps Lock** on Windows, and speak into the focused box). Without it, use the mic button or type.
- **Fresh data:** in DevTools console run `localStorage.clear()` and reload. **Reset demo data**
  at the bottom of the control room sidebar resets just the incidents.
- **Open four tabs**, already signed in. Fastest: on the home page click **Demo ▾** and pick a role
  — one click signs in and opens it.
  1. **Witness** — phone-sized window (DevTools → device toolbar), home page
  2. **Police** — Demo ▾ → *Police control room*
  3. **Hospital** — Demo ▾ → *Hospital desk · General Hospital* (a Vyttila report goes there)
  4. *(optional)* **Admin** — Demo ▾ → *State admin*

### Demo sign-ins (demo mode only, all passwords `demo1234`)

| Role | Email | Signs in at | Sees |
|---|---|---|---|
| Police / control room | `police@demo.in` | `/control/login` | All incidents, map, verify, dispatch, voice commands |
| Hospital — General Hospital (Kochi) | `general.hospital@demo.in` | `/hospital/login` | Patients sent to General Hospital |
| Hospital — City Hospital (Kakkanad) | `hospital@demo.in` | `/hospital/login` | Patients sent to City Hospital |
| State admin | `admin@demo.in` | `/login` | Hospitals, police and district admins, audit log, every district |
| District admin (Ernakulam) | `ekm.admin@demo.in` | `/login` | Ernakulam only |

Other hospitals: `mch.kochi@demo.in`, `aluva.dh@demo.in`, `thrissur.mch@demo.in`,
`kozhikode.mch@demo.in`, `tvm.mch@demo.in`, `kollam.dh@demo.in`. A report goes to the
**nearest** hospital. Witnesses don't need an account.

## The script (spoken lines in *italics*, ~400 words fits 3:00)

**0:00–0:12 · The problem** *(witness home screen)*
> *"Kerala sees around 48,000 road accidents a year. Witnesses panic, don't know who to call, and
> typing a form in a hurry is the last thing they can do. AcciVoice lets them just speak."*

**0:12–0:55 · The witness reports by voice** *(witness tab)*
1. Tap **മലയാളം** for a second — *"The whole witness app works in Malayalam or English"* — and back.
2. Tap **Report accident**; the **Wispr Flow** card appears.
   *"Wispr Flow is built in. I just hold my Wispr key and speak."*
3. Hold Fn and say: **"Vyttila junction-il bus-um bike-um idichu. Bike rider injured aanu. Road block aanu."**
4. **Done speaking** → review: *"It understood the place, vehicles, injury and blocked road, so
   priority is high. Anything unclear is flagged, never guessed."*
5. **Looks right** → **Say all your details** (or hold Fn):
   **"My name is Athira, my number is 98470 01234, email athira at gmail dot com."**
   *"Even contact details are one sentence."*
6. **Submit** → **Track**: *"The witness sees: police are checking your report."*

**0:55–1:35 · Police verify and act — by voice** *(police tab → open the new ACC-10xx)*
> *"Every report reaches the police first. Because someone is injured, the nearest hospital is
> already pre-alerted — help never waits for paperwork."*
1. Point at **Call** (the witness's number, police only) and the location card —
   GPS ± metres or *approximate* — with **Directions**.
2. Click the **Voice commands** box, hold Fn: **"Verify report, dispatch police and start diversion."**
3. **Check update** (preview) → **Confirm**.
   *"One sentence, three actions — and nothing changes until the officer confirms."*

**1:35–2:15 · Hospital takes the patient — by voice** *(hospital tab: General Hospital)*
1. Click the **Voice commands** box, hold Fn: **"Accept patient, dispatch nearest ambulance."**
2. **Check command** → accept → request ambulance → dispatch Ambulance Unit 3 → **Confirm**.
   *"It knows an ambulance has to be requested before it's dispatched."*
3. The crew's updates follow by themselves (about 70 s: en route → at the scene → patient on
   board → handed over), or say **"Ambulance en route, reached the scene"**, then
   **"Patient on board"**, then **"Patient received"** — or cut the wait in editing.
   End on **Patient received**.

**2:15–2:40 · Close the loop** *(police tab, then witness phone)*
1. Hold Fn: **"Police reached the scene, traffic normal, close the incident."** → **Check update** → **Confirm**.
2. Witness phone: *Incident closed — thank you for reporting* (flip to **മലയാളം** to show it in Malayalam).
   *"And the witness was kept informed at every step."*

**2:40–3:00 · Wrap-up**
> *"Voice drives the whole workflow — witness, police and hospital. Next.js and FastAPI on
> Supabase, role-based access, a full Malayalam interface, and it runs with one command:
> docker compose up. AcciVoice: speak the accident, and the right help moves."*

## More example reports (tested — they read correctly in demo and live mode)

| Say | Result |
|---|---|
| *Vyttila junction-il bus-um bike-um idichu. Bike rider injured aanu. Road block aanu.* | Injury + blocked · HIGH · hospital pre-alerted |
| *Aluva bypass-il lorry-um car-um idichu. Car driver injured aanu. Road block illa.* | Injury, road clear · HIGH |
| *There was an accident near Palarivattom bypass. A car hit an auto rickshaw. No one injured, but the road is blocked.* | No injury, blocked · police only |
| *വൈറ്റിലയിൽ ബസ്സും ബൈക്കും കൂട്ടിയിടിച്ചു. ബൈക്ക് യാത്രക്കാരന് പരിക്കുണ്ട്. റോഡ് ബ്ലോക്ക് ആണ്.* | Malayalam script · injury + blocked |
| *Kalamassery HMT junction-il randu car thammil idichu. Aarkum parikk illa. Road block illa.* | Minor · police can verify and close without attending |

Avoid for now (the rule-based extractor misreads them): *"Nobody **is** injured"* (say *"No one
injured"*), *"Road block **alla**"* (say *"illa"*), and Malayalam *ബസും / ബ്ലോക്കാണ്* (use
*ബസ്സും / ബ്ലോക്ക് ആണ്*).

## Recording tips

- Record in parts (witness, police, hospital, close) and join them — easier than one perfect take.
- Show the Wispr Flow key press at least once (a caption like "Holding Fn — Wispr Flow" helps).
- If something is misheard, carry on: the review screen and the **Check update** preview are the
  safety step, and that's a feature.
- Keep it under **3:00** — the submission bounces back at 3:01.

## If something goes wrong

- **No mic / speech not recognised:** type or paste the sentence into the box, then continue.
  Firefox has no browser speech recognition — use Chrome or Wispr Flow.
- **Odd or stale data:** **Reset demo data**, or `localStorage.clear()` and reload.
- **Page shows a 500 after pulling new code (local dev):** stop the dev server, `rm -rf .next`, start again.

Everything in demo mode is simulated: no real police, ambulance or hospital is contacted.
