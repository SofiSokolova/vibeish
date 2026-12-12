# meetup-lifecycle Specification

## Purpose

Defines how a meetup ends: cancelled by its organizer or over after its day, then a few more days of chat, a read-only archive, and finally its deletion with everything in it.

## Requirements

### Requirement: Cancelling a meetup
The organizer SHALL be able to cancel a meetup with "Cancel" until it starts, after confirming "Cancel the meetup?". A cancelled meetup leaves the feed, shows as "Cancelled" to the organizer, the people in its group and those waiting for an answer, and cannot be reopened.

#### Scenario: People waiting or coming
- **WHEN** someone waits for an answer or is invited and the organizer taps "Cancel"
- **THEN** the confirmation says the meetup will leave the feed, the people will see that it's cancelled and its chat stays open for 3 more days, with "Cancel meetup" and "Keep it"

#### Scenario: Cancelled
- **WHEN** the organizer taps "Cancel meetup"
- **THEN** the meetup shows as "Cancelled", nobody can ask to join it and the organizer can no longer invite anyone

#### Scenario: Nobody asked yet
- **WHEN** nobody waits for an answer or is invited
- **THEN** the confirmation says "Nobody has asked to join yet, so the meetup will simply be deleted.", and "Cancel meetup" deletes the meetup so it leaves "My meetups"

#### Scenario: Keeping it
- **WHEN** the organizer taps "Keep it"
- **THEN** nothing changes

#### Scenario: Already started
- **WHEN** the meetup has started
- **THEN** it has no "Cancel", and the server refuses to cancel it

#### Scenario: Cancelling fails
- **WHEN** the meetup cannot be cancelled, for example without a connection
- **THEN** the confirmation says "No connection. Check your internet and try again." or "Something went wrong. Please try again." and the meetup stays as it was

### Requirement: Chat closing time
A meetup's chat SHALL take messages until the end of the third day after the meetup's day, or after the day it was cancelled if that came first, in the meetup city's time zone, and SHALL then stay as an archive that its members can read but not write in.

#### Scenario: After the meetup
- **WHEN** a meetup takes place on Saturday 5 December
- **THEN** its members can write in the chat until the end of Tuesday 8 December

#### Scenario: Cancelled early
- **WHEN** a meetup set for Saturday is cancelled on the Monday before
- **THEN** its members can write until the end of that Thursday

#### Scenario: Writing after the chat closed
- **WHEN** someone sends a message after the chat closed, for example from a screen opened earlier
- **THEN** the server refuses it

### Requirement: Deleting old meetups
A month after its chat closes, a meetup SHALL be deleted together with its chat, messages and requests, within the hour, and SHALL leave every list.

#### Scenario: Month after the chat closed
- **WHEN** a month has passed since a meetup's chat closed
- **THEN** the meetup, its chat with the messages and its requests are deleted, and it no longer shows under "Past"
