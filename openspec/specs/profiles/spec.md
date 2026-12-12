# profiles Specification

## Purpose

Lets people see who someone is before and after meeting them: someone else's profile as others see it, and the places in the app it opens from.

## Requirements

### Requirement: Opening someone's profile
The app SHALL open a person's profile from the organizer on a meetup's screen, from a request on the Requests screen and from the sender's name above a message in a meetup chat.

#### Scenario: Organizer of a meetup
- **WHEN** the person taps the organizer ("Hosted by {{name}}") on the screen of someone else's meetup
- **THEN** the organizer's profile opens

#### Scenario: Request to join
- **WHEN** the organizer taps the photo, the name or the arrow of a request on the Requests screen
- **THEN** the profile of the person who sent it opens

#### Scenario: Name in a chat
- **WHEN** the person taps the name above someone's message in a meetup chat
- **THEN** that person's profile opens

#### Scenario: Own name
- **WHEN** the person taps their own name in one of these places
- **THEN** their own Profile screen opens

#### Scenario: Deleted account
- **WHEN** the organizer or the message's sender has deleted the account
- **THEN** their name opens nothing

### Requirement: What someone's profile shows
Someone else's profile SHALL show their photo, name, city, languages, About text and hobbies with levels, and nothing about their meetups.

#### Scenario: Full profile
- **WHEN** someone's profile opens
- **THEN** it shows their photo, their name, their city and the languages they speak, "About" with their text and "Hobbies" with each hobby's level, with "Report" and "Block" pinned at the bottom

#### Scenario: No photo
- **WHEN** the person has no photo
- **THEN** the first letter of their name shows in its place

#### Scenario: No About text
- **WHEN** the person has written nothing about themselves
- **THEN** the profile has no "About" section

#### Scenario: Hobby without a level
- **WHEN** the person gave no level for a hobby
- **THEN** that hobby shows without a level

#### Scenario: Someone the person blocked
- **WHEN** the person has blocked them
- **THEN** "Unblock" takes the place of "Block"

#### Scenario: Unavailable profile
- **WHEN** the account has been deleted by the time the profile opens
- **THEN** the screen says "This profile isn't available." and has no buttons

#### Scenario: Loading fails
- **WHEN** the profile cannot be loaded, for example without a connection
- **THEN** the screen says "Couldn't load the profile. Check your internet connection and try again."
