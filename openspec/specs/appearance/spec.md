# appearance Specification

## Purpose

Lets people choose between the light (day) and dark (night) look of the app, or let it follow the device's theme.

## Requirements

### Requirement: Theme choice
The app SHALL show either its light or its dark theme, following the device's theme unless the person picked "Light" or "Dark".

#### Scenario: Following the device
- **WHEN** the theme is "System" and the device switches to dark mode
- **THEN** the app switches to its dark theme

#### Scenario: Fixed theme
- **WHEN** the person picked "Light"
- **THEN** the app stays light whatever the device's theme

### Requirement: Changing the theme
The app SHALL change the theme from "Theme" in settings, with "Light", "Dark" and "System", and from the sun and moon in the menu, with light and dark only, and SHALL apply it at once.

#### Scenario: In settings
- **WHEN** the person taps "Dark" under "Theme" in settings
- **THEN** the app turns dark at once and "Dark" is shown as chosen

#### Scenario: In the menu
- **WHEN** the person taps the sun in the menu
- **THEN** the app turns light, and settings show "Light" as chosen

### Requirement: Theme remembered on the device
The app SHALL remember the chosen theme on the device and use it the next time the app starts.

#### Scenario: Next start
- **WHEN** the person picked "Dark" and opens the app again
- **THEN** the app opens dark
