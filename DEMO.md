# AcciVoice Kerala: 3-minute demo

A script for presenting the whole system: a witness reports by voice, the control room
and hospital respond, and the admin manages who can sign in.

## Before you start

- Run the frontend in mock mode (`NEXT_PUBLIC_USE_MOCK=true` in `frontend/.env.local`),
  then `cd frontend && rm -rf .next && npm run dev`. No backend is needed.
- Use **Chrome**: it has the most reliable voice recognition.
- Open three windows side by side:
  1. **Phone view** (DevTools → device toolbar, e.g. iPhone 12): `http://localhost:3000`
  2. **Control room**: `http://localhost:3000/control`
  3. **Hospital desk**: `http://localhost:3000/hospital`
- To reset the incidents, use **Reset demo data** at the bottom of the control room sidebar.
  To reset everything, including accounts, run `localStorage.clear()` in the browser console and reload.

### Demo sign-ins (mock mode only)

From the home page, the **Police · Hospital · Admin** links at the bottom open each console's sign-in.

All passwords are `demo1234`.

| Role | Email | Signs in at | Sees |
|---|---|---|---|
| Police / control room | `police@demo.in` | `/control/login` | All incidents, map, dispatch |
| Hospital desk | `hospital@demo.in` | `/hospital/login` | Patients sent to City Hospital |
| State admin | `admin@demo.in` | `/login` | Hospitals, police and district admins, audit log, every district |
| District admin (Ernakulam) | `ekm.admin@demo.in` | `/login` | Ernakulam hospitals and staff only |

Witnesses do not need an account. They can report as a guest.

## The script

**0:00 · The problem (15 s).**
"When people see an accident they panic, don't know the number, or can't explain where
they are. AcciVoice lets a witness just *speak*, in Malayalam, Manglish or English."

**0:15 · Witness reports (60 s)** (phone window)
1. Tap **മലയാളം** at the top to show the Malayalam interface, then switch back if you like.
2. Tap the red **Report accident** button and allow the microphone.
3. Say: *"Kakkanad junctioninte aduthu oru accident undayi. Bike-um car-um aanu.
   Bike rider injured aanu. Road block aanu."*
4. The review screen shows what the AI understood: location, vehicles, injury, road blocked and
   **HIGH** priority. Point out that anything it is unsure of is flagged, never guessed.
5. Confirm, add a name and phone number, and send. Note the incident number (**ACC-1024**) and open
   **Track**.

**1:15 · Control room responds (35 s)** (control window)
1. ACC-1024 appears on the board and the map marked **Unverified**: every report reaches
   police first. Because an injury was reported, the nearest hospital (City Hospital) already
   got a **pre-alert**, so medical help doesn't wait.
2. Point out the witness's name and phone with **Call** (police only) and the location card
   (GPS ± metres, **Directions**). Tap **Verify report** (a false or duplicate report would be
   **Rejected**, which withdraws the hospital pre-alert). Then tap **Dispatch police**, and on
   the Traffic tab, **Initiate diversion**.
3. Switch to the phone: "Police are checking your report" has changed, and each service and
   the timeline update on their own.

**1:50 · Hospital takes the patient (30 s)** (hospital window)
1. ACC-1024 is waiting. Tap **Accept incident**.
2. **Request ambulance**, then **Dispatch** the nearest unit. The crew's updates now arrive by
   themselves: at the scene → patient on board → handed over (**Patient received**).
3. The phone follows along: *On the way to City Hospital*, then *The injured person is at City
   Hospital*. In the control room, **Ready to close** appears once police are on scene and
   traffic is normal — tap **Resolve incident**, and the phone shows *Incident closed — thank
   you for reporting*.

**2:20 · Who's allowed in (30 s)** (sign in as `admin@demo.in` at `/login`)
1. **Police** tab: create an officer account. They must change the password the first
   time they sign in.
2. **District admins** tab: each district has its own admin, who only sees that district.
3. **Audit log**: every change is recorded with who made it. Passwords are never logged.

**2:50 · Close (10 s).**
"Voice in, help out: the witness speaks and every responder sees the same live picture."

## If something goes wrong

- **Microphone blocked or no speech recognised:** on the listening screen, type or paste
  the sentence above into the text box, then tap **Done speaking**.
- **Stale or odd data:** use **Reset demo data**, or clear localStorage (see above) and reload.
- **Page shows a 500 after pulling new code:** stop the dev server, `rm -rf .next`,
  then start it again.

Everything in mock mode is simulated: no real police, ambulance or hospital is contacted.
