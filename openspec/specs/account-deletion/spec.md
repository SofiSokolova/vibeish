# account-deletion Specification

## Purpose

Lets people delete their account themselves, and defines what goes with it and what stays for the other people they met.

## Requirements

### Requirement: Deleting the account
"Delete account" in settings SHALL ask "Delete your account?", saying what will be deleted and what stays, and "Delete for good" SHALL delete the account for good, sign the person out and open the sign-in screen with "Your account has been deleted."

#### Scenario: Deleted
- **WHEN** the person taps "Delete account" and then "Delete for good"
- **THEN** the account is deleted, the person is signed out and the sign-in screen says "Your account has been deleted."

#### Scenario: Kept
- **WHEN** the person taps "Cancel" in the confirmation
- **THEN** nothing changes

#### Scenario: Deleting fails
- **WHEN** the account cannot be deleted, for example without a connection
- **THEN** the confirmation says "Something went wrong. Please try again." and the person stays signed in

#### Scenario: Signing in again
- **WHEN** someone signs in later with the deleted account's email address
- **THEN** they start onboarding as a new person and nothing of the old account comes back

### Requirement: What goes with the account
Deleting an account SHALL delete the person's profile, all their photos, hobbies, requests and swipes, and SHALL free the places they had in groups.

#### Scenario: Invited to a meetup
- **WHEN** the person was in the group of someone else's meetup
- **THEN** their place in the group opens again and they leave its chat

#### Scenario: Photos
- **WHEN** the account is deleted
- **THEN** every photo the person uploaded is deleted, and the account is not deleted while any is left

### Requirement: What stays for others
Deleting an account SHALL keep the person's messages in their chats and their meetups that others are in, both without the person's name, so the others keep their chats.

#### Scenario: Messages
- **WHEN** the person wrote in a meetup's chat
- **THEN** their messages stay, shown from "Deleted account"

#### Scenario: Organizer's upcoming meetups
- **WHEN** the person organized an upcoming meetup that someone waits on or is invited to
- **THEN** the meetup is cancelled and stays for those people, with "Deleted account" in place of the organizer

#### Scenario: Organizer's past meetups
- **WHEN** the person organized a meetup that has started or is over and that someone waited on or was invited to
- **THEN** the meetup and its chat stay for the others until they are deleted with time, as `meetup-lifecycle` describes

#### Scenario: Meetups nobody is in
- **WHEN** the person organized a meetup that nobody waits on or is invited to
- **THEN** the meetup is deleted with the account

### Requirement: A ban outlives the account
Deleting an account SHALL NOT lift a ban on its email address: a new profile cannot be created with it, also when written with another +tag or, for Gmail, with dots added or removed.

#### Scenario: Banned person signs up again
- **WHEN** a banned person deletes their account and signs in again with the same address
- **THEN** onboarding refuses to create a profile, as `onboarding` describes
