# my-meetups Specification

## Purpose

Keeps a person's own side of meetups in one screen: the meetups they created and the requests they sent to join others, each with where it stands and what to do next.

## Requirements

### Requirement: Meetups screen
"Meetups" in the feed's bottom bar and "My meetups" in the menu SHALL open "Meetups" with two tabs, "My meetups" and "My requests", each with how many meetups it holds, and SHALL load them again each time the screen comes back into view.

#### Scenario: Order
- **WHEN** a tab opens
- **THEN** the meetups still ahead come first, soonest first

#### Scenario: Back from publishing
- **WHEN** the person publishes a meetup and taps "OK"
- **THEN** the Meetups screen opens with the new meetup under "My meetups"

#### Scenario: Loading fails
- **WHEN** the meetups cannot be loaded
- **THEN** the screen says "Couldn't load your meetups. Check your internet connection and try again." with "Try again"

### Requirement: My meetups
Each meetup the person created SHALL show when and where it is, the open spots while it takes requests, and a status: "In the feed", "New requests: {{number}}", "Group complete · {{taken}}/{{total}}", "Cancelled" or "Over".

#### Scenario: New requests
- **WHEN** requests wait for the organizer's answer
- **THEN** the status says "New requests: {{number}}" and "Requests" shows their number in a badge

#### Scenario: Requests button
- **WHEN** the meetup is neither cancelled nor over, and someone waits for an answer or is already invited
- **THEN** the meetup has "Requests", which opens its requests screen

#### Scenario: Chat button
- **WHEN** the meetup's chat is open, from the first invitation on
- **THEN** the meetup has "Chat" with the number of unread messages in a badge

#### Scenario: Cancel button
- **WHEN** the meetup has not started and is not cancelled
- **THEN** it has "Cancel", as `meetup-lifecycle` describes

#### Scenario: Cancelled or over
- **WHEN** the meetup was cancelled or its day is over
- **THEN** its card fades and the status says "Cancelled" or "Over"

#### Scenario: None yet
- **WHEN** the person has created no meetups
- **THEN** the tab says "Meetups you create will show up here." with "Create a meetup"

### Requirement: My requests
Each request to join someone else's meetup SHALL show when and where the meetup is, "hosted by" with the organizer's name, and a status: "Waiting for an answer", "You're invited!", "Not this time", "No spots left", "Cancelled" or "Over". Withdrawn requests are not listed.

#### Scenario: Waiting
- **WHEN** the request waits for an answer
- **THEN** it shows "Your note:" with the note, if there is one, and "Withdraw request"

#### Scenario: Invited
- **WHEN** the organizer invited the person
- **THEN** the status says "You're invited!" and "Open chat" shows the number of unread messages in a badge

#### Scenario: Group filled up
- **WHEN** the group filled up before the organizer answered
- **THEN** the status says "No spots left"

#### Scenario: Organizer's account deleted
- **WHEN** the organizer has deleted their account
- **THEN** the request shows no organizer's name

#### Scenario: None yet
- **WHEN** the person has not asked to join any meetup
- **THEN** the tab says "Meetups you ask to join will show up here."

### Requirement: Past meetups
Meetups whose day is over SHALL fold into "Past" with their number at the bottom of each tab, latest first, opened with a tap. Of past requests only those the person was invited to stay, for their chat.

#### Scenario: Day over
- **WHEN** a meetup's day is over on the person's device
- **THEN** it moves from the upcoming ones to "Past"

#### Scenario: Opening the past
- **WHEN** the person taps "Past"
- **THEN** the past meetups show under it, and the next tap folds them again

#### Scenario: Past request not invited
- **WHEN** the day of a meetup is over and the person's request was not accepted
- **THEN** the request no longer shows
