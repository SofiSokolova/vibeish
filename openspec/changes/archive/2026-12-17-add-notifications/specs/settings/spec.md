# Spec Delta

## MODIFIED Requirements

### Requirement: Settings screen
The gear on the profile SHALL open "Settings" with the groups "General" ("Email", "App language", "City", "Notifications"), "Appearance" ("Theme"), "Safety" ("Blocked users", "Community rules") and "Account" ("Delete account"), and with "Sign out" and the app's version pinned at the bottom.

#### Scenario: Email
- **WHEN** settings open
- **THEN** "Email" shows the address the person signs in with, and it cannot be changed there

#### Scenario: Version
- **WHEN** settings open
- **THEN** "Vibeish" with the app's version shows under "Sign out"

#### Scenario: Community rules
- **WHEN** the person taps "Community rules"
- **THEN** a dialog shows the six rules accepted in onboarding, closed with "Done"

#### Scenario: Other settings
- **WHEN** the person taps "App language" or "Notifications", changes "Theme", or taps "Blocked users", "Sign out" or "Delete account"
- **THEN** the app behaves as `app-language`, `notifications`, `appearance`, `blocking`, `sign-in` and `account-deletion` describe
