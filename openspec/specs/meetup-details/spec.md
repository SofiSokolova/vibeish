# meetup-details Specification

## Purpose

Shows everything about one meetup on its own screen, so a person can read it in full before asking to join or skipping it.

## Requirements

### Requirement: Meetup screen
The meetup's screen, "Meetup", SHALL show the hobby with its picture, who the meetup is for and the organizer with their own level in the hobby, then the title, "About the meetup" with the organizer's text, when, how many people, the cost, "Meetup languages" and the place.

#### Scenario: When
- **WHEN** the screen opens
- **THEN** it shows the weekday, the date and the time, or "Time agreed in the chat" instead of the time

#### Scenario: People
- **WHEN** the screen opens
- **THEN** it shows how many of the group's places are taken and "Open spots: {{left}}", or "No spots left" when none is

#### Scenario: Cost
- **WHEN** people chip in or the meetup is paid
- **THEN** it shows "≈ {{price}} per person" with "Chip in", or "{{price}} per person" with "Paid", and only "Free" for a free meetup

#### Scenario: No text
- **WHEN** the organizer wrote no details
- **THEN** the screen has no "About the meetup" section

#### Scenario: Organizer's account deleted
- **WHEN** the organizer has deleted their account
- **THEN** "Deleted account" shows in place of their name and photo

#### Scenario: Taller than the phone
- **WHEN** the meetup doesn't fit the phone, as with a long text from the organizer or with very large text
- **THEN** what is on the screen scrolls away below the phone's status bar and never shows behind the clock, and its end stays above the phone's navigation bar

### Requirement: Responding on the meetup screen
On someone else's meetup the screen SHALL pin "NAH" and "VIBE · ask to join" at the bottom while the person can still ask to join, and otherwise SHALL show there where they stand with it. The person's own meetup has neither.

#### Scenario: Asking to join
- **WHEN** the person taps "VIBE · ask to join" and sends the request from the note sheet
- **THEN** the buttons give way to "Request sent", or "Request sent, {{name}} will see your note." when there is a note, and the meetup no longer shows in the feed

#### Scenario: Skipping
- **WHEN** the person taps "NAH"
- **THEN** the screen closes, back to the feed, and the meetup no longer shows there

#### Scenario: Request already sent
- **WHEN** the person's request waits for an answer, was accepted, was declined or was withdrawn
- **THEN** the bottom shows "Request sent", "You're invited!", "Not this time" or "Request withdrawn" instead of the buttons

#### Scenario: Cancelled or over
- **WHEN** the meetup was cancelled, or its day is over
- **THEN** the bottom shows "Cancelled" or "Over" instead of the buttons

#### Scenario: No spots left
- **WHEN** the person has not asked to join and the group is full
- **THEN** the bottom shows "No spots left" instead of the buttons

#### Scenario: Own meetup
- **WHEN** the person opens a meetup they created
- **THEN** there are no buttons at the bottom

### Requirement: Meetups that can't be shown
The screen SHALL show a meetup only to its organizer, to people who asked to join it, and to everyone else once it has passed review and no block keeps it out, as `blocking` describes, and SHALL say when it cannot be shown.

#### Scenario: Not found
- **WHEN** the meetup was deleted, or the person may not see it
- **THEN** the screen says "Meetup not found."

#### Scenario: Loading fails
- **WHEN** the meetup cannot be loaded
- **THEN** the screen says "Couldn't load your meetups. Check your internet connection and try again." with "Try again"
