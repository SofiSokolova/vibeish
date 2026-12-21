# Spec Delta

## MODIFIED Requirements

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

## ADDED Requirements

### Requirement: Address suggestions
The "Email" field SHALL let the device offer an address it keeps for filling in forms.

#### Scenario: Saved address
- **WHEN** the person taps the "Email" field on a device that keeps their address and fills in forms
- **THEN** the device can offer the address, and picking it fills the field
