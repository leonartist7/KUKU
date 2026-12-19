import {Redirect} from "expo-router";
import {useAuth} from "../src/AuthContext";
import {accountDestination} from "../src/onboarding";

export default function Index() {
  const {user} = useAuth();
  return user === undefined ? null : <Redirect href={accountDestination(user)}/>;
}
