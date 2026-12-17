# settings Specification

## Purpose

Gathers what a person sets for their account and the app in one place: the language, the city, the theme, the people they blocked, the community rules, signing out and deleting the account.

## Requirements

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

### Requirement: Changing the city
"City" in settings SHALL show the person's city and SHALL let them change it to another supported city or to a city that isn't listed, saving the change at once.

#### Scenario: Another listed city
- **WHEN** the person taps "City" and picks another listed city
- **THEN** it is saved, the dialog closes and "City" shows the new city

#### Scenario: Same city
- **WHEN** the person picks the city they already have
- **THEN** the dialog closes and nothing changes

#### Scenario: City not listed
- **WHEN** the person picks "My city isn't listed", types the name in "Which city?" and taps "Save"
- **THEN** that name is saved as their city and the dialog closes

#### Scenario: Unlisted city's name missing
- **WHEN** the person taps "Save" with "Which city?" empty
- **THEN** the field says "Enter your city." and nothing is saved

#### Scenario: Cancelling a typed city
- **WHEN** the person types a city's name and taps "Cancel" instead of "Save"
- **THEN** the dialog closes and the city stays as it was

#### Scenario: Saving fails
- **WHEN** the city cannot be saved
- **THEN** the dialog stays open with "No connection. Check your internet and try again." or "Something went wrong. Please try again."
