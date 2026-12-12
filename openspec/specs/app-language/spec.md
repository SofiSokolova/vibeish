# app-language Specification

## Purpose

Shows the app in the person's language: one of English, Estonian, Russian, Ukrainian, Finnish and Latvian, taken from the device until the person picks another one.

## Requirements

### Requirement: Language at first start
On a device where no language was chosen yet, the app SHALL use the first of the device's preferred languages that it supports, and English when it supports none of them.

#### Scenario: Supported device language
- **WHEN** the device's preferred language is Estonian and nothing was chosen in the app
- **THEN** the app opens in Estonian

#### Scenario: Unsupported device language
- **WHEN** none of the device's preferred languages is supported
- **THEN** the app opens in English

### Requirement: Choosing the language
The app SHALL offer the six languages, each named in itself ("English", "Eesti", "Русский", "Українська", "Suomi", "Latviešu"), from the language button on the sign-in screen and from "App language" in settings, and SHALL switch to the chosen one at once.

#### Scenario: Choosing on the sign-in screen
- **WHEN** the person taps the language button on the sign-in screen and picks a language
- **THEN** the list closes and every text in the app is shown in that language

#### Scenario: Choosing in settings
- **WHEN** the person taps "App language", which shows the current language, and picks another one
- **THEN** the list closes and the app switches to it

### Requirement: The choice is remembered
The app SHALL remember the chosen language on the device and use it the next time the app starts, signed in or not.

#### Scenario: Next start
- **WHEN** the person chose Ukrainian and opens the app again
- **THEN** the app opens in Ukrainian, whatever the device's language

### Requirement: Language saved with the account
For a signed-in person the app SHALL save the app language to their account when the profile is created and every time they change it.

#### Scenario: Changing it while signed in
- **WHEN** a signed-in person with a profile picks another language
- **THEN** their account holds the new language
