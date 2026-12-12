# onboarding Specification

## Purpose

Turns a newly signed-in person into a member: they accept the community rules, say who they are, pick hobbies and a city, and only then is their profile created.

## Requirements

### Requirement: Four steps
Onboarding SHALL go through the steps "Rules", "About you", "Hobbies" and "City" in that order, under a progress bar of four parts with each step's name under its part, and with each step's main button pinned at the bottom.

#### Scenario: Progress
- **WHEN** a step is open
- **THEN** the parts of that step and the steps before it are lit, and its name is highlighted

#### Scenario: Back to the previous step
- **WHEN** the person taps the back button, or the Android back button, on any step after "Rules"
- **THEN** the previous step opens with what was entered still there

#### Scenario: Leaving from the first step
- **WHEN** the person taps the back button, labelled "Sign out", on "Rules"
- **THEN** they are signed out and the sign-in screen opens

### Requirement: Nothing is saved before the end
The app SHALL create the profile, with everything entered in all four steps, only when the person taps "Done" on the last step.

#### Scenario: Leaving midway
- **WHEN** the person signs out or closes the app before tapping "Done"
- **THEN** no profile exists, and the next sign-in starts onboarding again

### Requirement: Rules step
The "Rules" step SHALL show "A few rules", why they matter and the six community rules, and SHALL go on only through "I accept the rules".

#### Scenario: Accepting
- **WHEN** the person taps "I accept the rules"
- **THEN** the "About you" step opens

### Requirement: About you step
The "About you" step SHALL ask for a name of up to 50 characters, a date of birth as day, month and year, and the languages the person speaks, and SHALL go on only when all three are valid and the person is at least 18.

#### Scenario: Languages to start with
- **WHEN** the step opens for the first time
- **THEN** "Languages you speak" already holds the app's current language, and the pencil opens the list of languages to change it

#### Scenario: Who sees the date of birth
- **WHEN** the person taps "?" next to "Date of birth"
- **THEN** it says "Vibeish is only for adults. Nobody else will see your date of birth."

#### Scenario: No name
- **WHEN** the person taps "Continue" with the name empty
- **THEN** the name field says "Enter your name."

#### Scenario: Impossible date
- **WHEN** the day, month and year do not make a real date, the year has fewer than 4 digits, or the age would be over 120
- **THEN** the date says "Check the date: day, month and year."

#### Scenario: Under 18
- **WHEN** the date of birth makes the person younger than 18 today
- **THEN** the date says "Sorry, Vibeish is only for people aged 18 and over." and the step does not go on

#### Scenario: No languages
- **WHEN** the person removed every language
- **THEN** the step says "Choose at least one language."

#### Scenario: All valid
- **WHEN** the name, an adult's date of birth and at least one language are entered and the person taps "Continue"
- **THEN** the "Hobbies" step opens

### Requirement: Hobbies step
The "Hobbies" step SHALL let the person pick any number of hobbies, each with an optional level, and SHALL let them skip the step.

#### Scenario: Picking a hobby
- **WHEN** the person taps a hobby that has levels
- **THEN** it is picked and a card next to it asks "What's your level?" with "Just starting", "Some experience" and "Pro", each with its hint, plus "No level" and "Remove hobby"

#### Scenario: Hobby without levels
- **WHEN** the person taps "Language exchange"
- **THEN** it is switched on or off without a level card

#### Scenario: Level shown on the hobby
- **WHEN** a level is chosen for a hobby
- **THEN** the hobby takes that level's color and dots, as the legend above the hobbies shows

#### Scenario: Skipping
- **WHEN** no hobby is picked
- **THEN** the main button reads "Skip for now" and opens the "City" step

#### Scenario: Going on
- **WHEN** at least one hobby is picked
- **THEN** the main button reads "Continue" and opens the "City" step

### Requirement: City step
The "City" step SHALL ask for the person's city from the supported cities (Tallinn, Tartu, Helsinki, Riga and Vilnius) or, with "My city isn't listed", for the name of another city.

#### Scenario: Supported city
- **WHEN** the person picks a listed city and taps "Done"
- **THEN** the profile is created with that city

#### Scenario: City not listed
- **WHEN** the person picks "My city isn't listed"
- **THEN** a "Which city?" field appears with the hint "We're not there yet. We'll note your city so we know where to go next."

#### Scenario: Unlisted city's name missing
- **WHEN** "My city isn't listed" is picked and the field is empty on "Done"
- **THEN** the field says "Enter your city."

#### Scenario: No city
- **WHEN** the person taps "Done" without picking a city
- **THEN** the step says "Choose your city."

### Requirement: Creating the profile
On "Done" the app SHALL create the profile with the name, date of birth, languages, hobbies with levels, city and current app language, and SHALL then open the feed.

#### Scenario: Created
- **WHEN** the profile is created
- **THEN** the feed opens

#### Scenario: Finished on another device
- **WHEN** the person already finished onboarding elsewhere
- **THEN** the app takes the existing profile and opens the feed

#### Scenario: Server finds the person under 18
- **WHEN** the server refuses the date of birth as under 18
- **THEN** the "About you" step opens with "Sorry, Vibeish is only for people aged 18 and over."

#### Scenario: Banned email address
- **WHEN** the email address belongs to an account that was banned, even under a different +tag or, for Gmail, with dots added or removed
- **THEN** no profile is created and the step says "You can't create a profile with this email address: it was banned for breaking the rules."

#### Scenario: No connection
- **WHEN** the profile cannot be created because there is no connection
- **THEN** the step says "No connection. Check your internet and try again." and keeps everything entered
