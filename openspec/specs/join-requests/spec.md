# join-requests Specification

## Purpose

Covers asking to join a meetup with a short note, taking the request back, and how the organizer answers requests and picks who comes.

## Requirements

### Requirement: Note with a request
Asking to join, from a card in the feed or the meetup's screen, SHALL open a sheet, "Note with your request", where the person can write a note of up to 300 characters or leave it empty before tapping "Send request". When someone the person blocked is in the group, a warning comes first, as `blocking` describes.

#### Scenario: Sheet
- **WHEN** the sheet opens
- **THEN** it has an empty "Note" field, "{{name}} will see your note and your profile." with the organizer's name, "Send request" and "Cancel"

#### Scenario: Ready for typing
- **WHEN** the sheet opens, also after the warning
- **THEN** the cursor is in the "Note" field and on a phone the keyboard is open, and it stays closed once the person closes it

#### Scenario: Sending
- **WHEN** the person taps "Send request", with or without a note
- **THEN** the request with the note goes to the organizer and the sheet closes

#### Scenario: Changing one's mind
- **WHEN** the person taps "Cancel" or beside the sheet
- **THEN** the sheet closes, nothing is sent and the card stays where it was

#### Scenario: Meetup closed meanwhile
- **WHEN** the meetup filled up, started, was cancelled or can no longer be seen by the time the request goes out
- **THEN** the sheet says "You can't ask to join this meetup anymore: it's full or closed." and nothing is sent

#### Scenario: Sent before
- **WHEN** the person already asked to join this meetup, for example on another device
- **THEN** the app treats the request as sent

#### Scenario: No connection
- **WHEN** the request cannot reach the server
- **THEN** the sheet says "No connection. Check your internet and try again." and keeps the note

### Requirement: Who can ask to join
The app SHALL accept a request only for someone else's meetup that is not cancelled, has passed review, has not started, has a free spot and is not kept out by a block, and SHALL keep one request per person and meetup.

#### Scenario: Own meetup
- **WHEN** a person tries to ask to join their own meetup
- **THEN** the request is refused

#### Scenario: One request
- **WHEN** a person has asked to join a meetup, even if they withdrew the request later
- **THEN** they cannot ask to join it again

### Requirement: Withdrawing a request
A request that still waits for an answer SHALL be withdrawn from "My requests" with "Withdraw request", after confirming "Withdraw your request?" with "You won't be able to ask to join this meetup again."

#### Scenario: Withdrawn
- **WHEN** the person taps "Withdraw request" and then "Withdraw"
- **THEN** the request is withdrawn, it leaves "My requests" and the organizer no longer sees it

#### Scenario: Kept
- **WHEN** the person taps "Cancel" in the confirmation
- **THEN** the request stays as it was

#### Scenario: Declined meanwhile
- **WHEN** the organizer declined the request before it was withdrawn, or the server cannot be reached
- **THEN** the confirmation says "Something went wrong. Please try again." or "No connection. Check your internet and try again."

### Requirement: Requests screen
"Requests" on the organizer's meetup SHALL open "Requests" with the meetup's title, who is in the group so far with the open spots, and under "New requests" each waiting request with the person's photo, name, level in the meetup's hobby, languages and note.

#### Scenario: Group so far
- **WHEN** the screen opens
- **THEN** it says "In the group:" with "you", or "you +" and the number of friends the organizer brings, and the names of the people invited, then how many places are taken and how many are open

#### Scenario: Group full
- **WHEN** every place in the group is taken
- **THEN** it says "Group complete, no spots left"

#### Scenario: Request without a level
- **WHEN** the person gave no level for the meetup's hobby
- **THEN** the request says "No level"

#### Scenario: No requests
- **WHEN** no request waits for an answer
- **THEN** "New requests" says "No new requests yet."

#### Scenario: Not the person's meetup
- **WHEN** the meetup does not exist or belongs to someone else
- **THEN** the screen says "Meetup not found."

#### Scenario: Loading fails
- **WHEN** the requests cannot be loaded
- **THEN** the screen says "Couldn't load the requests. Check your internet connection and try again." with "Try again"

### Requirement: Answering requests
The organizer SHALL answer each waiting request with "Invite" or "Not this time". Inviting adds the person to the group and to the meetup's chat, and declining tells them "Not this time".

#### Scenario: Inviting
- **WHEN** the organizer taps "Invite"
- **THEN** the request shows "In the group", the person joins the group and its chat, and they see "You're invited!" with "Open chat"

#### Scenario: First invitation
- **WHEN** the organizer invites the first person
- **THEN** the meetup's chat opens for the organizer and that person, and "Group chat" appears on the requests screen

#### Scenario: Declining
- **WHEN** the organizer taps "Not this time"
- **THEN** the request shows "Answer sent: not this time" and the person sees "Not this time"

#### Scenario: No spots left
- **WHEN** the group is full
- **THEN** "Invite" reads "No spots" and cannot be tapped, while "Not this time" still can

#### Scenario: Answer refused
- **WHEN** the group filled up, the meetup started or was cancelled, or the request was answered or withdrawn meanwhile
- **THEN** the request says "There are no spots left in the group.", "The meetup has already started or was cancelled." or "This request was already answered or withdrawn."
