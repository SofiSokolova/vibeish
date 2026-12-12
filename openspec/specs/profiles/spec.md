# profiles Specification

## Purpose

Lets people show who they are and see who someone is before and after meeting them: their own profile with a photo, name, city, languages, a few words about themselves and hobbies with levels, which they keep up to date themselves, and someone else's profile as others see it, with the places in the app it opens from.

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

### Requirement: Own profile screen
"Profile" in the feed's bottom bar SHALL open the person's own profile: their photo, name, city and the languages they speak, "About me" and "Hobbies", with "Edit profile" and a gear button that opens "Settings".

#### Scenario: Full profile
- **WHEN** the person opens their profile
- **THEN** it shows their photo in a ring, their name, their city with the languages they speak, "About me" with their text and "Hobbies" with each hobby's level

#### Scenario: No photo
- **WHEN** the person has no photo
- **THEN** the first letter of their name shows in its place

#### Scenario: No About text
- **WHEN** the person has written nothing about themselves
- **THEN** "About me" says "Nothing here yet."

#### Scenario: City not listed
- **WHEN** the person's city is not one of the supported cities
- **THEN** the profile shows the city's name as they typed it

#### Scenario: Loading fails
- **WHEN** the profile cannot be loaded, for example without a connection
- **THEN** the screen says "Couldn't load your profile" and "Check your internet connection and try again." with "Try again"

### Requirement: Hobbies changed on the profile
The profile SHALL let the person add and remove hobbies and change their levels right there, and SHALL save each change at once.

#### Scenario: Changing a level
- **WHEN** the person taps one of their hobbies that has levels
- **THEN** the level card opens with "What's your level?", the three levels, "No level" and "Remove hobby", and the choice is saved at once

#### Scenario: Adding and removing hobbies
- **WHEN** the person taps the pencil next to "Hobbies", switches hobbies on or off and taps "Done"
- **THEN** the changes are saved and the profile shows the new hobbies

#### Scenario: No hobbies yet
- **WHEN** the person has no hobbies
- **THEN** "Hobbies" shows "Choose hobbies", which opens the same list

#### Scenario: Saving fails
- **WHEN** a hobby change cannot be saved
- **THEN** the saved hobbies show again with "No connection. Check your internet and try again." or "Something went wrong. Please try again." under them

### Requirement: Editing the profile
"Edit profile" SHALL open an editor for the photo, the name of up to 50 characters, "About you" of up to 500 characters and "Languages you speak", which saves them together with "Save" pinned at the bottom.

#### Scenario: Saved
- **WHEN** the person taps "Save" with a name and at least one language
- **THEN** the changes are saved and the profile opens again, showing them

#### Scenario: About text length
- **WHEN** the person types in "About you"
- **THEN** a counter shows how many of the 500 characters are used, and no more can be typed

#### Scenario: Changing languages
- **WHEN** the person taps the pencil next to "Languages you speak"
- **THEN** a list of languages opens to pick from, closed with "Done"

#### Scenario: No name
- **WHEN** the person taps "Save" with the name empty
- **THEN** the name field says "Enter your name." and nothing is saved

#### Scenario: No languages
- **WHEN** the person taps "Save" with no language picked
- **THEN** the editor says "Choose at least one language." and nothing is saved

#### Scenario: Leaving without saving
- **WHEN** the person goes back without tapping "Save"
- **THEN** the profile stays as it was

#### Scenario: Saving fails
- **WHEN** the changes cannot be saved
- **THEN** "No connection. Check your internet and try again." or "Something went wrong. Please try again." shows above "Save" and everything entered stays

### Requirement: Profile photo
The editor SHALL let the person add, change or remove their photo, showing a new photo or the removal first and saving it only once the person confirms.

#### Scenario: Choosing a photo
- **WHEN** the person taps "Add photo", or "Change photo" when they have one, and picks a photo
- **THEN** it shows cropped to a square with "This is how your photo will look in your profile.", "Save photo" and "Cancel"

#### Scenario: Square crop
- **WHEN** the person picks a photo on Android
- **THEN** they choose the square to keep, while on the web the middle of the photo is kept

#### Scenario: Saving the photo
- **WHEN** the person taps "Save photo"
- **THEN** the new photo replaces the old one on their profile

#### Scenario: Saved with the rest
- **WHEN** a new photo or a removal is shown but not confirmed and the person taps "Save"
- **THEN** the photo change is saved together with the rest

#### Scenario: Cancelling
- **WHEN** the person taps "Cancel" under a new photo or a removal
- **THEN** the saved photo shows again and nothing changes

#### Scenario: Removing the photo
- **WHEN** the person taps "Remove photo"
- **THEN** the editor asks "Remove the photo from your profile?", and "Remove" deletes the photo so the first letter of the name takes its place

#### Scenario: Who sees the photo
- **WHEN** the person taps "?" next to the photo buttons
- **THEN** it says "Everyone signed in to Vibeish can see your photo."

#### Scenario: Photo fails
- **WHEN** the chosen photo cannot be read or the upload is refused
- **THEN** the editor says "Couldn't upload the photo. Try another one." and the saved photo stays

#### Scenario: No connection for the photo
- **WHEN** the photo change cannot reach the server
- **THEN** the editor says "No connection. Check your internet and try again." and the change waits to be saved again

### Requirement: Photos stay inside the app
Profile photos SHALL be visible only to people signed in to Vibeish, never through a public link.

#### Scenario: Not signed in
- **WHEN** someone who is not signed in tries to open a profile photo
- **THEN** the photo is not shown
