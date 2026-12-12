# meetup-creation Specification

## Purpose

Lets anyone create a meetup in one form: the hobby and who it is for, what, when and where, how many people, the cost and the languages, then check its card and publish it.

## Requirements

### Requirement: New meetup form
"Create" in the feed's bottom bar SHALL open "New meetup" with "Hobby", "Who it's for", "Title", "Details", "When", "Where", "How many people", "Cost" and "Meetup languages" in that order, "Publish" pinned at the bottom and a close button at the top.

#### Scenario: Closing the form
- **WHEN** the person taps the close button
- **THEN** the form closes and nothing is published

#### Scenario: Something missing
- **WHEN** the person taps "Publish" while a field still has a problem
- **THEN** nothing is published, each such field says what is wrong, and from then on the messages follow the person's corrections

#### Scenario: What each field asks for
- **WHEN** the form is checked
- **THEN** the messages are "Choose a hobby.", "Write a title of at least 3 characters.", "Choose a day.", "This time has already passed. Choose a later one.", "Choose a place.", "Enter the amount per person." and "Choose at least one language."

### Requirement: Hobby and who it's for
The form SHALL ask for the meetup's hobby, chosen from a dialog, and for hobbies with levels SHALL ask who the meetup is for, "Any level" until the person picks a level.

#### Scenario: Choosing the hobby
- **WHEN** the person taps "Choose a hobby", picks a hobby in the "Hobby" dialog and taps "Done"
- **THEN** the hobby shows with its picture and a pencil to change it

#### Scenario: Remembered hobby
- **WHEN** the person ticks "Remember for my next meetups" in the dialog
- **THEN** the next new meetup on this device starts with that hobby

#### Scenario: Who it's for
- **WHEN** the person taps the "Who it's for" button, which shows the current choice
- **THEN** a card opens next to it with "Any level", "For beginners", "For the experienced" and "For pros"

#### Scenario: Hobby without levels
- **WHEN** the hobby is "Language exchange"
- **THEN** the form has no "Who it's for" and the meetup is for any level

#### Scenario: Group size suggested by the hobby
- **WHEN** the person picks a hobby and has not changed the group size yet
- **THEN** "In total" becomes that hobby's usual group size

### Requirement: Title and details
The form SHALL take a title of 3 to 80 characters with a counter, and optional details of up to 1000 characters.

#### Scenario: Short title
- **WHEN** the title has fewer than 3 characters, not counting spaces around it
- **THEN** publishing stops with "Write a title of at least 3 characters."

### Requirement: When the meetup is
The form SHALL ask for a day from today through the next 11 months and a time in 5-minute steps, 18:00 unless changed, or let the time be agreed in the chat. The day and time are the local time of the meetup's city.

#### Scenario: Choosing the day
- **WHEN** the person taps "Choose a day"
- **THEN** the "When" dialog offers "Today", "Tomorrow", a month calendar starting on Monday where past days cannot be picked, the hours and minutes, and "We'll agree on the time in the chat"

#### Scenario: Day chosen
- **WHEN** a day is chosen and the dialog is closed with "Done"
- **THEN** the field shows the day and time and is itself the button to change them

#### Scenario: Time agreed in the chat
- **WHEN** the person ticks "We'll agree on the time in the chat"
- **THEN** the time can't be picked, the field shows the day followed by "time agreed in the chat", and the meetup counts as starting at the end of that day

#### Scenario: Time already passed
- **WHEN** the chosen day and time are not in the future
- **THEN** publishing stops with "This time has already passed. Choose a later one."

### Requirement: Where the meetup is
The form SHALL let the person find the place by name or address in one of the supported cities, starting in their own city or in Tallinn, and SHALL send the search nothing but the typed text and the city's area.

#### Scenario: Searching
- **WHEN** the person taps "Choose a place", picks a city and types at least 2 characters in "Search for a place"
- **THEN** matching places show with "© OpenStreetMap contributors", and picking one closes the dialog and shows the place with its city

#### Scenario: Too short
- **WHEN** fewer than 2 characters are typed
- **THEN** the dialog says "Start typing a place or an address."

#### Scenario: Nothing found
- **WHEN** the search finds nothing
- **THEN** the dialog says "Nothing found. Try another name."

#### Scenario: Search fails
- **WHEN** the place search does not answer
- **THEN** the dialog says "Place search isn't answering. Check your internet and try again."

#### Scenario: Cancelling
- **WHEN** the person taps "Cancel"
- **THEN** the dialog closes and the place stays as it was

### Requirement: How many people
The form SHALL ask how many people are "Already going", the person and the friends they bring, from 1, and how many "In total", up to 50 and always more than are already going, with a row of seats showing "You", the friends and the free places.

#### Scenario: Starting values
- **WHEN** the form opens
- **THEN** "Already going" is 1 and "In total" is the hobby's usual group size, or 4 before a hobby is picked

#### Scenario: Limits
- **WHEN** "Already going" is one less than "In total", or "In total" is 50
- **THEN** the plus button of that number cannot be tapped

### Requirement: Cost
The form SHALL ask whether the meetup is "Free", people "Chip in" or it is "Paid", and for the last two the amount per person in euros above zero, written with a dot or a comma.

#### Scenario: Explaining the options
- **WHEN** the person taps "?" next to "Cost"
- **THEN** it says what chipping in and paid mean, and that money goes directly between people, not through the app

#### Scenario: No amount
- **WHEN** "Chip in" or "Paid" is chosen and the amount is empty or zero
- **THEN** publishing stops with "Enter the amount per person."

### Requirement: Meetup languages
The form SHALL ask for up to 10 languages of the meetup, starting with the languages from the person's profile, or the ones they asked the form to remember.

#### Scenario: Changing the languages
- **WHEN** the person taps the pencil next to "Meetup languages"
- **THEN** a list opens with their own languages first, then the rest, and "Remember for my next meetups"

#### Scenario: No language
- **WHEN** no language is picked
- **THEN** publishing stops with "Choose at least one language."

### Requirement: Preview and publishing
"Publish" SHALL first show the meetup's card as the feed will show it, under "Preview" with "Confirm" and "Back", and only "Confirm" SHALL publish it. A published meetup goes into the feed at once.

#### Scenario: Back to editing
- **WHEN** the person taps "Back" in the preview
- **THEN** the form is as it was and nothing is published

#### Scenario: Published
- **WHEN** the person taps "Confirm" and the meetup is published
- **THEN** the dialog says "Your meetup is live" and "It's in the feed now, and requests will show up in My meetups.", and "OK" opens the Meetups screen in place of the form

#### Scenario: Publishing fails
- **WHEN** the meetup cannot be published
- **THEN** the preview stays open with "No connection. Check your internet and try again." or "Something went wrong. Please try again."
