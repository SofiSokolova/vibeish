# sign-in Specification

## Purpose

Lets people into the app without a password: they get a code by email and type it in, and the same steps serve new and returning people. Also covers signing out.

## Requirements

### Requirement: Sign-in screen
The sign-in screen SHALL show the Vibeish wordmark and the language button at the top, "Friends with no benefits" and what the app is for on the email step only, and "18+ only" at the bottom, and SHALL be the only screen a signed-out person can open.

#### Scenario: Signed out
- **WHEN** a person who is not signed in opens the app or any of its addresses
- **THEN** the sign-in screen opens with the "Email" field and "Get a code"

#### Scenario: Language button
- **WHEN** the person taps the language button, a globe with the current language's short code such as "UK"
- **THEN** the "Language" list opens, as described in `app-language`

#### Scenario: Asking for the code
- **WHEN** a code was sent and the screen asks for it
- **THEN** the wordmark and the language button stay, and "Friends with no benefits" and what the app is for are gone

#### Scenario: Taller than the phone
- **WHEN** the screen doesn't fit the phone, as on a small one with very large text
- **THEN** it scrolls below the phone's status bar and never shows behind the clock

### Requirement: Request a code by email
The app SHALL send a sign-in code to a valid email address and then ask for that code. New and returning people go through the same steps.

#### Scenario: Valid address
- **WHEN** the person enters an email address and taps "Get a code" or submits the field
- **THEN** a code is sent to that address, in lower case and without surrounding spaces, and the screen says "We sent a code to {{email}}. It can take a minute to arrive, so check your spam folder too."

#### Scenario: Not an email address
- **WHEN** the entered text is not shaped like an email address
- **THEN** no code is sent and the field says "Check the email address."

#### Scenario: Too many requests
- **WHEN** the server refuses because of too many requests
- **THEN** the field says "Too many attempts. Wait a minute and try again."

#### Scenario: Address the mail service won't send to
- **WHEN** the mail service does not accept the address
- **THEN** the field says "We can't send email to this address yet."

#### Scenario: No connection
- **WHEN** the request cannot reach the server
- **THEN** the field says "No connection. Check your internet and try again."

### Requirement: Address suggestions
The "Email" field SHALL let the device offer an address it keeps for filling in forms.

#### Scenario: Saved address
- **WHEN** the person taps the "Email" field on a device that keeps their address and fills in forms
- **THEN** the device can offer the address, and picking it fills the field

### Requirement: Enter the code
The app SHALL sign the person in with the 6-digit code from the email, checking it as soon as all digits are typed or pasted.

#### Scenario: Correct code
- **WHEN** the person types or pastes all 6 digits of a valid code
- **THEN** the person is signed in without tapping "Sign in"

#### Scenario: Incomplete code
- **WHEN** the person taps "Sign in" with fewer than 6 digits
- **THEN** the field says "Enter the whole code from the email."

#### Scenario: Wrong or expired code
- **WHEN** the code is wrong or has expired
- **THEN** the field says "This code is wrong or has expired. Check it or get a new one."

### Requirement: New code and another address
On the code step the app SHALL let the person ask for a new code once a minute and go back to change the address.

#### Scenario: Waiting for a new code
- **WHEN** less than a minute has passed since the last code was sent
- **THEN** the link reads "New code in {{seconds}} s", counting down, and cannot be tapped

#### Scenario: Sending a new code
- **WHEN** the minute has passed and the person taps "Send a new code"
- **THEN** the typed code is cleared, a new code is sent and the countdown starts again

#### Scenario: Different address
- **WHEN** the person taps "Use a different email"
- **THEN** the email step returns with the address kept and the code cleared

### Requirement: Where signing in leads
After signing in, the app SHALL open onboarding for a person without a profile and the feed for a person who has one, and SHALL keep the person signed in on the device.

#### Scenario: First sign-in
- **WHEN** a person without a profile signs in
- **THEN** onboarding opens

#### Scenario: Returning person
- **WHEN** a person who finished onboarding signs in
- **THEN** the feed opens

#### Scenario: Reopening the app
- **WHEN** a signed-in person opens the app again on the same device
- **THEN** they are still signed in, and the app opens onboarding if they have no profile yet and the feed otherwise

#### Scenario: Profile cannot be checked
- **WHEN** the app cannot check whether the signed-in person has a profile, for example without a connection
- **THEN** a screen says "Couldn't load your profile" and "Check your internet connection and try again.", with "Try again", which checks again, and "Sign out"

### Requirement: Account deleted notice
After an account is deleted on the device, the sign-in screen SHALL say so until someone signs in again.

#### Scenario: Right after deletion
- **WHEN** the sign-in screen opens after the person deleted their account
- **THEN** it shows "Your account has been deleted." above the "Email" field

#### Scenario: Next sign-in
- **WHEN** anyone signs in on that device afterwards
- **THEN** the notice no longer shows

### Requirement: Sign out
The app SHALL sign the person out on the current device only, from "Sign out" in settings or in the menu, and then show the sign-in screen.

#### Scenario: Signing out
- **WHEN** the person taps "Sign out" in settings or in the menu
- **THEN** they are signed out on this device and the sign-in screen opens

#### Scenario: Other devices
- **WHEN** the person signs out on one device
- **THEN** they stay signed in on their other devices

#### Scenario: No connection
- **WHEN** signing out fails, for example without a connection
- **THEN** the person stays signed in and the app says "No connection. Check your internet and try again."
