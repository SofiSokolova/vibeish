# sign-in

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

#### Scenario: Taller than the phone
- **WHEN** the screen doesn't fit the phone, as on a small one with very large text
- **THEN** it scrolls below the phone's status bar and never shows behind the clock
